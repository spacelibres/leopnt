'use client';
import {useLanguage} from '@/lib/i18n';
import {analysisMessage,reportInference} from '@/lib/analysis-copy';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {Suspense,useEffect,useMemo,useState} from 'react';
import {ArrowUpRight,Satellite as SatelliteIcon,MapPin,Search,Clock3,Plus,Minus,Pause,Play,Layers3,RotateCcw} from 'lucide-react';
import {observe,isFresh,formatTime,stateAt,MAX_AGE_HOURS,type OrbitRecord} from '@/lib/starlink';
import {useCatalog,CatalogNotice} from './catalog-provider';
import {useAnalysis} from '@/hooks/use-analysis';
import {useIpLocation} from '@/hooks/use-ip-location';
import {WindowTable} from './window-table';
import './orbit-instruments.css';
const Globe=dynamic(()=>import('./globe').then(m=>m.Globe),{ssr:false,loading:()=><div className="globe-stage globe-loading"><div className="loading-orbit"/></div>});

function SatelliteFromUrl({records,onSelect}:{records:OrbitRecord[];onSelect:(id:number)=>void}){
  const query=useSearchParams();
  const requestedId=query.get('sat');
  useEffect(()=>{
    if(!records.length)return;
    const requested=records.find(record=>record.noradId===Number(requestedId));
    onSelect((requested??records[0]).noradId);
  },[records,requestedId,onSelect]);
  return null;
}

export function Dashboard({consoleMode=false}:{consoleMode?:boolean}){
  const {locale,t}=useLanguage();
  const {catalog,error:catalogError}=useCatalog(),records=catalog?.records??[];
  const {location,loading:locating,refresh:relocate}=useIpLocation();
  const observer=useMemo(()=>location?{lat:location.latitude,lon:location.longitude,height:0}:null,[location]);
  const [base,setBase]=useState<number|null>(null),[seconds,setSeconds]=useState(0),[playing,setPlaying]=useState(false),[speed,setSpeed]=useState(1),[selected,setSelected]=useState<number|null>(null),[showOrbits,setShowOrbits]=useState(true),[zoom,setZoom]=useState(0),[search,setSearch]=useState('');
  const {report,busy,progress,error,run}=useAnalysis();
  const referenceTime=catalog?Date.parse(catalog.latestEpoch):null;
  const [historical,setHistorical]=useState(false);
  useEffect(()=>{
    if(referenceTime===null)return;
    const now=Date.now();
    const stale=Math.abs(now-referenceTime)>MAX_AGE_HOURS*3600000;
    setBase(stale?referenceTime:now);
    setHistorical(stale);
  },[referenceTime]);
  useEffect(()=>{
    if(!catalog||base===null||!observer)return;
    run(catalog.records,{...observer,start:base,minutes:60,minElevation:10,frequencyGHz:12,stepSeconds:60});
  },[catalog,base,observer,run]);
  useEffect(()=>{if(!playing)return;const timer=setInterval(()=>setSeconds(s=>Math.min(3600,s+speed)),1000);return()=>clearInterval(timer);},[playing,speed]);
  useEffect(()=>{if(seconds>=3600)setPlaying(false);},[seconds]);
  const time=(base??0)+seconds*1000;
  const sat=records.find(s=>s.noradId===selected);
  const observation=useMemo(()=>sat&&observer&&isFresh(sat,time)?observe(sat,time,observer):null,[sat,time,observer]);
  const visible=useMemo(()=>observer?records.reduce((n,r)=>n+(isFresh(r,time)&&(observe(r,time,observer)?.elevation??-90)>=10?1:0),0):0,[records,time,observer]);
  const filtered=report?.windows.filter(w=>w.end>time)??[];
  const choices=useMemo(()=>records.filter(r=>`${r.name} ${r.noradId}`.toLowerCase().includes(search.toLowerCase())).slice(0,80),[records,search]);
  const selectedState=sat&&isFresh(sat,time)?stateAt(sat,time):null;
  const currentGeometry=report?.geometry[Math.min(Math.floor(seconds/60),report.geometry.length-1)];
  const place=location?[location.city,location.region,location.country].filter(Boolean).join(' · ')||t('当前网络位置','Current network location'):'';
  const stationLabel=locating?t('正在通过 IP 地址定位','Locating from your IP address'):location?place:t('IP 定位不可用','IP location unavailable');
  const coordinates=location?`${Math.abs(location.latitude).toFixed(4)}° ${location.latitude<0?'S':'N'} · ${Math.abs(location.longitude).toFixed(4)}° ${location.longitude<0?'W':'E'}`:'';

  const resetClock=()=>{
    setBase(Date.now());
    setHistorical(false);
    setSeconds(0);
    setPlaying(false);
  };
  const entries=[
    [t("轨道高度","Orbital altitude"), selectedState ? selectedState.geodetic.height.toFixed(1)+' km' : '—'],
    [t("本机仰角","Elevation at your location"), observation ? observation.elevation.toFixed(1)+'°' : '—'],
    [t("本机方位角","Azimuth at your location"), observation ? observation.azimuth.toFixed(1)+'°' : '—'],
    [t("斜距","Slant range"), observation ? observation.rangeKm.toFixed(1)+' km' : '—'],
    [t("几何多普勒 · 12 GHz","Geometric Doppler · 12 GHz"), observation ? (observation.dopplerHz/1000).toFixed(1)+' kHz' : '—']
  ];
  const metrics=[
    [t("目录卫星","Catalog satellites"), catalog?.count.toLocaleString(locale)??'—'],
    [t("本机可见","Visible from your location"),catalog?String(visible):'—'],
    [t("剩余过境窗口","Upcoming passes"),busy?progress+'%':report?String(filtered.length):'—'],
    [t("当前 GDOP","Current GDOP"),currentGeometry?.gdop?.toFixed(2)??'—']
  ];
  return <div className="telemetry-page">
    <Suspense fallback={null}><SatelliteFromUrl records={records} onSelect={setSelected}/></Suspense>
    <section className="telemetry-stage instrument-surface" aria-labelledby="console-title">
      <header className="telemetry-heading">
        <h1 id="console-title"><em>Starlink</em> {t("星座控制台","Observatory")}</h1>
        <p><MapPin size={13}/>{stationLabel} {coordinates&&<span>{coordinates}</span>}
          <button type="button" className="orbit-nav-button telemetry-relocate" onClick={relocate} disabled={locating}>{locating?t('定位中','Locating'):t('重新定位','Locate again')}</button>
        </p>
        {!locating&&!location&&<div className="epoch-label orbit-epoch-note" role="alert"><MapPin size={13}/><span>{t("无法通过 IP 地址定位；请检查网络后重试。","Could not determine your location from your IP address. Check your connection and try again.")}</span></div>}
        {historical&&referenceTime!==null?<div className="epoch-label orbit-epoch-note" role="status"><Clock3 size={13}/><span>{t("历史星历回放 ·","Epoch replay ·")} {formatTime(referenceTime,true,locale)} {t('CST','UTC+8')}</span></div>:<CatalogNotice/>}
      </header>
      <div className="telemetry-plot">
      <div className="telemetry-world">
        {catalog&&base!==null?<Globe time={time} records={records} selected={selected} showOrbits={showOrbits} zoom={zoom} onSelect={setSelected} interactive={consoleMode} station={observer}/>:<div className="globe-loading">{!catalogError && <div className="loading-orbit"/>}<span>{catalogError ? t("星历暂不可用","Orbital elements unavailable") : t("正在读取本地星历","Loading local orbital elements")}</span></div>}
      </div>
      <div className="telemetry-tools" role="group" aria-label={t("地球视图工具","Globe controls")}>
        <button className="orbit-nav-button" aria-label={t("放大地球","Zoom in")} title={t("放大地球","Zoom in")} onClick={()=>setZoom(z=>z+1)}><Plus size={17}/></button>
        <button className="orbit-nav-button" aria-label={t("缩小地球","Zoom out")} title={t("缩小地球","Zoom out")} onClick={()=>setZoom(z=>z-1)}><Minus size={17}/></button>
        <button className="orbit-nav-button" aria-label={t("切换选中卫星轨迹","Show selected orbit")} title={t("切换选中卫星轨迹","Show selected orbit")} aria-pressed={showOrbits} onClick={()=>setShowOrbits(v=>!v)}><Layers3 size={16}/></button>
        <button className="orbit-nav-button" aria-label={t("回到当前时间","Return to current time")} title={t("回到当前时间","Return to current time")} onClick={resetClock}><RotateCcw size={16}/></button>
      </div>
      <div className="telemetry-legend">
        <span><i/>{t("全量有效星历","Valid catalog objects")}</span><span><i/>{t("选中卫星轨迹","Selected orbit")}</span><span><i/>{t("本机观测站","Your station")}</span>
        <small>SGP4 · WGS84</small>
      </div>
      </div>
      <aside className="telemetry-inspector" aria-label={t("选中卫星详情","Selected satellite details")}>
        <h2><SatelliteIcon size={22}/>{sat?.name??t("等待星历","Awaiting orbital elements")}</h2>
        <span className="instrument-id">NORAD {selected??'—'}</span>
        <dl>{entries.map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
        <label htmlFor="sat-search"><Search size={14}/>{t("查找卫星","Find satellite")}</label>
        <input id="sat-search" value={search} onChange={e=>setSearch(e.target.value)} placeholder={t("卫星名称或 NORAD 编号","Satellite name or NORAD ID")}/>
        <label className="sr-only" htmlFor="satellite-picker">{t("选择 Starlink 卫星","Select a Starlink satellite")}</label>
        <select id="satellite-picker" value={selected??''} onChange={e=>setSelected(Number(e.target.value))}>
          {sat&&!choices.some(r=>r.noradId===selected)&&<option value={sat.noradId}>{sat.name}</option>}
          {choices.map(r=><option key={r.noradId} value={r.noradId}>{r.name} / {r.noradId}</option>)}
        </select>
        <small>{search&&!choices.length?t("未找到匹配卫星，请调整搜索条件。","No matching satellites. Try a different name or NORAD ID."):t("选择列表最多显示 80 颗匹配卫星。","The list shows up to 80 matching satellites.")}</small>
      </aside>
      <div className="telemetry-dock">
        <div className="telemetry-stats">{metrics.map(([key,value])=><div key={key}><span>{key}</span><strong>{value}</strong></div>)}</div>
        <div className="telemetry-clock">
          <button className="orbit-nav-button" aria-label={playing?t("暂停播放","Pause playback"):t("播放时间","Play timeline")} disabled={!catalog} onClick={()=>{if(seconds>=3600)setSeconds(0);setPlaying(v=>!v);}}>{playing?<Pause size={15}/>:<Play size={15}/>}</button>
          <time>{base!==null?formatTime(time,false,locale):'—'} <small>{t('CST','UTC+8')}</small></time>
          <label className="sr-only" htmlFor="timeline">{t("模拟时间","Simulation time")}</label><input id="timeline" type="range" min="0" max="3600" step="5" value={seconds} onChange={e=>setSeconds(Number(e.target.value))}/>
          <span>+1 h</span>
          <select aria-label={t("播放倍速","Playback speed")} value={speed} onChange={e=>setSpeed(Number(e.target.value))}><option value={1}>1×</option><option value={10}>10×</option><option value={60}>60×</option></select>
        </div>
      </div>
    </section>
    {error&&<p className="error-message" role="alert">{analysisMessage(error,locale)}</p>}
    <div className="telemetry-reports">
      <section className="instrument-sheet"><header><h2>{t("本机过境窗口","Passes over your location")}</h2><Link className="orbit-nav-button" href="/opportunities">{t("完整分析","Full analysis")}<ArrowUpRight size={14}/></Link></header>
        <p>{busy?t(`正在传播全量星历 ${progress}%`,`Propagating the full catalog · ${progress}%`):t("未来一小时 · IP 定位站点 · 最低仰角 10° · * 表示窗口在分析边界截断","Next hour · IP-located station · Minimum elevation 10° · * marks a window clipped to the analysis interval")}</p><WindowTable windows={filtered.slice(0,4)} compact emptyMessage={catalogError ? t("星历暂不可用","Orbital elements unavailable.") : (busy ? t("正在计算过境窗口…","Computing passes…") : !catalog ? t("等待星历目录载入。","Waiting for the local catalog.") : undefined)}/>
      </section>
      <section className="instrument-sheet"><header><h2>{t("计算与推断","Orbital geometry")}</h2><Link className="orbit-nav-button" href="/docs">{t("计算模型","Calculation model")}<ArrowUpRight size={14}/></Link></header>
        <ul>{report?reportInference(report,locale).slice(0,3).map(line=><li key={line}>{line}</li>):<li>{t("星历载入后开始计算观测几何。","Observation geometry is calculated once the catalog loads.")}</li>}</ul>
        <p>{t("实际定位仍需信号与时钟观测。","Positioning also requires signal and clock measurements.")}</p>
      </section>
    </div>
  </div>;
}
