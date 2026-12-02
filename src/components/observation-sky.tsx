'use client';
import {useLanguage} from '@/lib/i18n';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import {ArrowUpRight,Radio} from 'lucide-react';
import {formatTime,isFresh,observe,type OrbitRecord,type Observer} from '@/lib/starlink';

type SkyPoint={id:number;name:string;elevation:number;azimuth:number;x:number;y:number};
type Props=Observer&{records:OrbitRecord[]|undefined;time:number;angle:number;city:string};
const rings=[0,30,60];
const bearings=Array.from({length:12},(_,i)=>i*Math.PI/6);
const radius=125;

export function ObservationSky({records,time,angle,city,lat,lon,height}:Props){
  const {locale,t}=useLanguage();
  const [points,setPoints]=useState<SkyPoint[]>([]);
  const [chosen,setChosen]=useState<number|null>(null);
  const [busy,setBusy]=useState(false);
  const ready=Number.isFinite(time)&&Math.abs(lat)<=90&&Math.abs(lon)<=180&&Number.isFinite(height)&&height>=-500&&height<=10000;
  useEffect(()=>{
    setPoints([]);
    setBusy(Boolean(records&&ready));
    if(!records||!ready)return;
    const visible:SkyPoint[]=[];
    const station={lat,lon,height};
    let cursor=0;
    let timer=window.setTimeout(batch,60);
    function batch(){
      if(!records)return;
      const end=Math.min(cursor+320,records.length);
      for(;cursor<end;cursor++){
        const record=records[cursor];
        if(!isFresh(record,time))continue;
        const state=observe(record,time,station);
        if(!state||state.elevation<angle)continue;
        const distance=radius*(1-state.elevation/90);
        const az=state.azimuth*Math.PI/180;
        visible.push({id:record.noradId,name:record.name,elevation:state.elevation,azimuth:state.azimuth,x:distance*Math.sin(az),y:-distance*Math.cos(az)});
      }
      if(cursor<records.length)timer=window.setTimeout(batch,0);
      else{visible.sort((a,b)=>b.elevation-a.elevation);setPoints(visible);setBusy(false);}
    }
    return ()=>window.clearTimeout(timer);
  },[records,ready,time,angle,lat,lon,height]);
  const selected=points.find(p=>p.id===chosen)??points[0];
  const selectionLabel=selected?'NORAD '+selected.id:'—';
  const countLabel=!records||!ready?'—':busy?'…':points.length.toLocaleString(locale);
  const emptyLabel=!records?t("等待本地星历","Waiting for the catalog"):!ready?t("请检查观测位置和开始时间","Check the station and start time"):busy?t("正在计算天区…","Computing sky positions…"):t("此场景暂无可见卫星","No visible satellites at this time");
  return <section className="sky-simulator instrument-surface" aria-labelledby="sky-title" aria-busy={busy}>
    <header className="sky-header"><h2 id="sky-title">{t(`${city}站天区`,`${city} sky plot`)}</h2>
      <p>{Number.isFinite(lat)&&Number.isFinite(lon)?Math.abs(lat).toFixed(3)+(lat<0?'° S':'° N')+' / '+Math.abs(lon).toFixed(3)+(lon<0?'° W':'° E'):t("待设置观测位置","Set station coordinates")}</p>
    </header>
    <svg className="sky-projection" viewBox="-172 -157 344 314" role="img" aria-label={t(`${city}站卫星方位与仰角，图心为天顶，外圈为地平线`,`Satellite azimuth and elevation at ${city}. Zenith is at the center and the horizon is the outer ring.`)}>
      <defs><radialGradient id="sky-rim"><stop offset="0" stopColor="var(--palette-primary)" stopOpacity=".12"/><stop offset=".89" stopColor="var(--palette-primary)" stopOpacity=".04"/><stop offset="1" stopColor="var(--palette-secondary)" stopOpacity=".1"/></radialGradient></defs>
      <circle r={radius} fill="url(#sky-rim)"/>
      {bearings.map(b=><line key={b} x1="0" y1="0" x2={(radius*Math.sin(b)).toFixed(3)} y2={(radius*Math.cos(b)).toFixed(3)} stroke="var(--palette-muted)" strokeOpacity=".13" strokeWidth=".6"/>)}
      {rings.map(el=><circle key={el} r={radius*(1-el/90)} fill="none" stroke="var(--palette-primary)" strokeOpacity={el===0?.46:.24} strokeWidth=".7"/>)}
      <circle r={radius*(1-angle/90)} fill="none" stroke="var(--palette-accent)" strokeOpacity=".7" strokeWidth=".8" strokeDasharray="2 4"/>
      <g fill="var(--palette-text)" fontSize="9" fontFamily="Consolas, monospace" textAnchor="middle"><text y="-137">N</text><text x="139" y="3">E</text><text y="143">S</text><text x="-139" y="3">W</text></g>
      <g fill="var(--palette-muted)" fontSize="6.5"><text x="4" y="-84">30°</text><text x="4" y="-42">60°</text></g>
      {points.map(p=><circle key={p.id} cx={p.x} cy={p.y} r={p.id===selected?.id?3.8:1.55} fill={p.id===selected?.id?'var(--palette-accent)':'var(--palette-primary)'} opacity={p.id===selected?.id?1:.78}><title>{p.name} · {p.elevation.toFixed(1)}°</title></circle>)}
      {selected&&<g className="sky-reticle" style={{transform:`translate(${selected.x}px,${selected.y}px)`}} fill="none" stroke="var(--palette-accent)"><circle r="8" opacity=".9"/><path d="M 0 0 l 14 -18 h 14" opacity=".7" strokeWidth=".65"/></g>}
      <path d="M -4 0 H 4 M 0 -4 V 4" stroke="var(--palette-secondary)" strokeWidth=".8"/>
    </svg>
    <div className="sky-readout">
      <span className="sky-elevation"><Radio size={12}/> {t("仰角 ≥","Elevation ≥")} {angle}°</span>
      <strong>{countLabel}<small> {t("颗可见","visible")}</small></strong>
      <time>{ready?formatTime(time,true,locale)+t(' CST',' UTC+8'):t("请设置开始时间","Set a start time")}</time>
    </div>
    <div className="sky-target">
      <label htmlFor="sky-object">{t("可见卫星","Visible satellite")} <span>{selectionLabel}</span></label>
      <select id="sky-object" disabled={!selected} value={selected?.id??''} onChange={e=>setChosen(Number(e.target.value))}>
        {!selected&&<option>{emptyLabel}</option>}
        {points.map(p=><option key={p.id} value={p.id}>{p.name} · {p.elevation.toFixed(1)}°</option>)}
      </select>
      {selected&&<Link className="orbit-nav-button" href={'/console?sat='+selected.id}>{t("查看轨道","View orbit")}<ArrowUpRight size={13}/></Link>}
    </div>
  </section>;
}
