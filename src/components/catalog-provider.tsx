'use client';
import {createContext,useContext,useEffect,useState} from 'react';
import type {OrbitRecord} from '@/lib/starlink';
import {usePathname} from 'next/navigation';
import {useLanguage, type Translate} from '@/lib/i18n';
export type CatalogPayload={id:string;dataMode:string;source:string;format:string;fetchedAt:string;latestEpoch:string;oldestEpoch:string;count:number;cacheAgeHours:number;warning:string|null;records:OrbitRecord[];updateMode:'automatic'};
type Context={catalog:CatalogPayload|null;loading:boolean;error:string};
const CatalogContext=createContext<Context>({catalog:null,loading:true,error:''});
function catalogError(message:string,t:Translate) {
  if (!message) return '';
  if (message.includes('npm run catalog:sync')) return t(message, 'No local Starlink catalog is available. Run npm run catalog:sync or npm run catalog:import, then restart the service.');
  if (message === '本地 Starlink 目录为空') return t(message, 'The local Starlink catalog is empty.');
  return t(message, /[\u3400-\u9fff]/.test(message) ? 'Unable to read the local Starlink catalog.' : message);
}
export function CatalogProvider({children}:{children:React.ReactNode}){
  const pathname=usePathname();
  const {t}=useLanguage();
  const needsCatalog=['/','/atlas','/guide','/console','/opportunities','/docs','/pitch'].includes(pathname);
  const [catalog,setCatalog]=useState<CatalogPayload|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
  useEffect(()=>{
    if(!needsCatalog||catalog)return;
    setLoading(true);setError('');
    const controller=new AbortController();
    async function loadLocal(){try{const request:RequestInit&{priority?:'high'|'low'|'auto'}={signal:controller.signal,cache:'no-store',priority:'high'};const response=await fetch('/api/starlink/catalog',request);const data=await response.json();if(!response.ok)throw new Error(data.error||'本地星历读取失败');if(!data.records?.length)throw new Error('本地 Starlink 目录为空');if(!controller.signal.aborted)setCatalog(data);}catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'本地星历读取失败');}finally{if(!controller.signal.aborted)setLoading(false);}}
    void loadLocal();return()=>controller.abort();
  },[needsCatalog]);
  return <CatalogContext.Provider value={{catalog,loading,error:catalogError(error,t)}}>{children}</CatalogContext.Provider>;
}
export function useCatalog(){return useContext(CatalogContext);}
/** Only show an actual data problem; no permanent source/download banner. */
export function CatalogNotice(){
  const {catalog,error}=useCatalog();
  const {t}=useLanguage();
  if(error)return <p className="error-message" role="alert">{error}</p>;
  if(catalog&&Math.abs(Date.now()-Date.parse(catalog.latestEpoch))>72*3600000)return <p className="error-message" role="alert">{t('本地星历已超出当前时刻的72小时时效范围。后台会自动尝试同步；也可手动运行 npm run catalog:sync，或分析星历对应的历史时段。','The local orbital data falls outside the 72-hour window for the current time. The service keeps retrying in the background. You can also run npm run catalog:sync or choose a time within the catalog’s epoch range.')}</p>;
  return null;
}
