import {getCatalog,catalogMetadata} from '@/lib/catalog';
import {clientIpFromHeaders,locateClient} from '@/lib/geo';
import {analyzeStarlinkAsync,validateAnalysis,type AnalysisSettings} from '@/lib/starlink';
export const runtime='nodejs';
export const dynamic='force-dynamic';
async function parseSettings(p:URLSearchParams,request:Request):Promise<AnalysisSettings>{
  const num=(key:string,fallback:number)=>{const value=p.get(key);if(value===null)return fallback;if(!value.trim()||!Number.isFinite(Number(value)))throw new Error(`${key} 必须为有效数字`);return Number(value);};
  if(p.has('constellation')&&!['Starlink','starlink','星链'].includes(p.get('constellation')!))throw new Error('本服务只支持 Starlink');
  const start=p.get('start');if(start!==null&&!/(Z|[+-]\d\d:\d\d)$/.test(start))throw new Error('start 必须是带时区的 ISO 时间');
  const height=num('height',0),minutes=num('minutes',60),minElevation=num('minElevation',10),frequencyGHz=num('frequencyGHz',12),stepSeconds=num('stepSeconds',60);
  let lat:number,lon:number;
  if(p.has('lat')||p.has('lon')){
    if(!p.has('lat')||!p.has('lon'))throw new Error('lat 和 lon 必须同时提供');
    lat=num('lat',NaN);lon=num('lon',NaN);
  }else{
    const location=await locateClient(clientIpFromHeaders(request.headers));
    if(!location)throw new Error('无法通过 IP 地址定位，请明确提供 lat 和 lon');
    lat=location.latitude;lon=location.longitude;
  }
  return {lat,lon,height,start:start===null?Date.now():Date.parse(start),minutes,minElevation,frequencyGHz,stepSeconds};
}
let running=false;
export async function GET(request:Request){
  let settings:AnalysisSettings;
  try{settings=await parseSettings(new URL(request.url).searchParams,request);validateAnalysis(settings,0);}catch(e){return Response.json({error:e instanceof Error?e.message:'参数无效'},{status:400});}
  if(running)return Response.json({error:'服务端正在分析，请稍后重试；网页分析在独立 Worker 中运行。'},{status:429,headers:{'Retry-After':'10'}});
  running=true;
  try{const c=await getCatalog();try{validateAnalysis(settings,c.records.length);}catch(e){return Response.json({error:e instanceof Error?e.message:'参数超限'},{status:400});}const report=await analyzeStarlinkAsync(c.records,settings);return Response.json({catalog:catalogMetadata(c),...report},{headers:{'Cache-Control':'no-store'}});}catch(e){return Response.json({error:e instanceof Error?e.message:'计算失败'},{status:503});}finally{running=false;}
}
