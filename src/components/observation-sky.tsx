'use client';
import {useLanguage} from '@/lib/i18n';
import Link from 'next/link';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowUpRight,Radio} from 'lucide-react';
import {MAX_AGE_HOURS,formatTime,isFresh,observe,type OrbitRecord,type Observer} from '@/lib/starlink';

type SkyPoint={id:number;name:string;elevation:number;azimuth:number;x:number;y:number;trend:'stable'|'entering'|'exiting'};
type PassSample={t:number;x:number;y:number;elevation:number};
type OrbitPass={start:number;end:number;maxElevation:number;samples:PassSample[]};
type Props=Observer&{records:OrbitRecord[]|undefined;angle:number;city:string};
const rings=[0,30,60];
const bearings=Array.from({length:12},(_,i)=>i*Math.PI/6);
const radius=125;
const sweepEnd=[radius*Math.sin(Math.PI/6),-radius*Math.cos(Math.PI/6)];
const sweepPath=`M 0 0 L 0 ${-radius} A ${radius} ${radius} 0 0 1 ${sweepEnd[0].toFixed(2)} ${sweepEnd[1].toFixed(2)} Z`;
const refreshMs=45000;
const passHorizonMs=6*3600000;
const passLookbackMs=30*60000;

function skySample(record:OrbitRecord,time:number,station:Observer):PassSample|null{
  const state=observe(record,time,station);
  if(!state)return null;
  const distance=radius*(1-state.elevation/90);
  const az=state.azimuth*Math.PI/180;
  return {t:time,elevation:state.elevation,x:distance*Math.sin(az),y:-distance*Math.cos(az)};
}

function toPath(samples:PassSample[]){
  return samples.map((sample,index)=>`${index?'L':'M'} ${sample.x.toFixed(2)} ${sample.y.toFixed(2)}`).join(' ');
}

function splitSegments(samples:PassSample[],predicate:(sample:PassSample)=>boolean){
  const groups:PassSample[][]=[];
  let current:PassSample[]=[];
  for(const sample of samples){
    if(predicate(sample))current.push(sample);
    else{if(current.length>1)groups.push(current);current=[];}
  }
  if(current.length>1)groups.push(current);
  return groups;
}

function crossingTime(a:PassSample,b:PassSample,threshold:number){
  const span=b.elevation-a.elevation;
  const ratio=span===0?0:(threshold-a.elevation)/span;
  return a.t+Math.max(0,Math.min(1,ratio))*(b.t-a.t);
}

function scanIntervals(record:OrbitRecord,start:number,end:number,minElevation:number,station:Observer){
  const intervals:{start:number;end:number;maxElevation:number}[]=[];
  let opened:number|null=null,peak=0,lastVisible=start;
  let previous:PassSample|null=null;
  for(let time=start;time<=end;time+=10000){
    const sample=skySample(record,time,station);
    if(!sample){previous=null;continue;}
    const visible=sample.elevation>=minElevation;
    if(visible){
      if(opened===null)opened=previous&&previous.elevation<minElevation?crossingTime(previous,sample,minElevation):time;
      peak=Math.max(peak,sample.elevation);
      lastVisible=time;
    }else if(opened!==null){
      intervals.push({start:opened,end:previous&&previous.elevation>=minElevation?crossingTime(previous,sample,minElevation):time,maxElevation:peak});
      opened=null;
    }
    previous=sample;
  }
  if(opened!==null)intervals.push({start:opened,end:lastVisible,maxElevation:peak});
  return intervals;
}

function buildPasses(record:OrbitRecord,start:number,end:number,minElevation:number,station:Observer){
  return scanIntervals(record,start,end,minElevation,station).map(interval=>{
    const from=Math.max(start,interval.start-180000),to=Math.min(end,interval.end+180000);
    const samples:PassSample[]=[];
    for(let time=from;time<=to;time+=3000){
      const sample=skySample(record,time,station);
      if(sample&&sample.elevation>=0)samples.push(sample);
    }
    samples.sort((a,b)=>a.t-b.t);
    return {...interval,samples:samples.filter((sample,index)=>index===0||sample.t!==samples[index-1].t)};
  }).sort((a,b)=>a.start-b.start);
}

function durationLabel(ms:number,unitMin:string,unitSec:string){
  const total=Math.max(0,Math.round(ms/1000));
  return `${Math.floor(total/60)}${unitMin} ${total%60}${unitSec}`;
}

export function ObservationSky({records,angle,city,lat,lon,height}:Props){
  const {locale,t}=useLanguage();
  const ready=Number.isFinite(lat)&&Math.abs(lat)<=90&&Number.isFinite(lon)&&Math.abs(lon)<=180&&Number.isFinite(height)&&height>=-500&&height<=10000;
  const [now,setNow]=useState(0);
  const [mountedAt,setMountedAt]=useState(0);
  const [candidates,setCandidates]=useState<Set<number>|null>(null);
  const [points,setPoints]=useState<SkyPoint[]>([]);
  const [chosen,setChosen]=useState<number|null>(null);
  const [busy,setBusy]=useState(false);
  const prevElevation=useRef<Map<number,number>>(new Map());

  const dataEpoch=useMemo(()=>{
    let latest=0;
    for(const record of records??[]){
      const epoch=Date.parse(record.epoch);
      if(epoch>latest)latest=epoch;
    }
    return latest;
  },[records]);
  const live=dataEpoch===0||now===0||Math.abs(now-dataEpoch)<=MAX_AGE_HOURS*3600000;
  const clock=now===0?0:live?now:dataEpoch+(now-mountedAt);
  const clockRef=useRef(clock);
  clockRef.current=clock;

  const recordMap=useMemo(()=>{
    const map=new Map<number,OrbitRecord>();
    for(const record of records??[])map.set(record.noradId,record);
    return map;
  },[records]);

  useEffect(()=>{
    const start=Date.now();
    setMountedAt(start);
    setNow(start);
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer=window.setInterval(()=>setNow(Date.now()),reduced?1000:100);
    return ()=>window.clearInterval(timer);
  },[]);

  useEffect(()=>{setChosen(null);prevElevation.current=new Map();},[lat,lon,height,angle]);

  useEffect(()=>{
    if(!records||!ready){setCandidates(null);setBusy(false);return;}
    let cancelled=false,running=false,timer=0;
    const station={lat,lon,height};
    const threshold=Math.max(-5,angle-15);
    setCandidates(null);
    setBusy(true);
    const run=()=>{
      if(cancelled||running||document.visibilityState==='hidden')return;
      running=true;
      const scanTime=clockRef.current||Date.now();
      const found=new Set<number>();
      let cursor=0;
      const batch=()=>{
        if(cancelled)return;
        const end=Math.min(cursor+360,records.length);
        for(;cursor<end;cursor++){
          const record=records[cursor];
          if(!isFresh(record,scanTime))continue;
          const state=observe(record,scanTime,station);
          if(state&&state.elevation>=threshold)found.add(record.noradId);
        }
        if(cursor<records.length)timer=window.setTimeout(batch,0);
        else{running=false;setCandidates(found);setBusy(false);}
      };
      batch();
    };
    run();
    const interval=window.setInterval(run,refreshMs);
    return ()=>{cancelled=true;window.clearInterval(interval);window.clearTimeout(timer);};
  },[records,ready,angle,lat,lon,height]);

  useEffect(()=>{
    if(!records||!ready||!candidates){setPoints([]);return;}
    const station={lat,lon,height};
    const evaluation=clock||Date.now();
    const previous=prevElevation.current;
    const nextElevation=new Map<number,number>();
    const visible:SkyPoint[]=[];
    for(const id of candidates){
      const record=recordMap.get(id);
      if(!record||!isFresh(record,evaluation))continue;
      const state=observe(record,evaluation,station);
      if(!state)continue;
      const prior=previous.get(id);
      const delta=prior===undefined?0:state.elevation-prior;
      nextElevation.set(id,state.elevation);
      if(state.elevation<angle)continue;
      const trend:SkyPoint['trend']=state.elevation<=angle+4&&delta>0.0008?'entering':state.elevation<=angle+4&&delta<-0.0008?'exiting':'stable';
      const distance=radius*(1-state.elevation/90);
      const az=state.azimuth*Math.PI/180;
      visible.push({id:record.noradId,name:record.name,elevation:state.elevation,azimuth:state.azimuth,x:distance*Math.sin(az),y:-distance*Math.cos(az),trend});
    }
    prevElevation.current=nextElevation;
    visible.sort((a,b)=>b.elevation-a.elevation);
    setPoints(visible);
  },[records,ready,candidates,clock,angle,lat,lon,height,recordMap]);

  const selectedRecord=chosen!==null?recordMap.get(chosen):undefined;
  const selectedPoint=chosen!==null?points.find(point=>point.id===chosen):undefined;
  const passAnchor=Math.floor(clock/refreshMs)*refreshMs;
  const passes=useMemo(()=>selectedRecord&&ready
    ?buildPasses(selectedRecord,passAnchor-passLookbackMs,passAnchor+passHorizonMs,angle,{lat,lon,height})
    :[],[selectedRecord,ready,passAnchor,angle,lat,lon,height]);
  const activePass=passes.find(pass=>clock>=pass.start&&clock<=pass.end);
  const nextPass=passes.find(pass=>pass.start>clock);
  const currentPass=activePass??nextPass;
  const entryPoint=currentPass?skySample(selectedRecord!,currentPass.start,{lat,lon,height}):null;
  const exitPoint=currentPass?skySample(selectedRecord!,currentPass.end,{lat,lon,height}):null;

  const countLabel=!records||!ready?'—':busy?'…':points.length.toLocaleString(locale);
  const emptyLabel=!records?t('等待本地星历','Waiting for the catalog'):!ready?t('请检查观测位置','Check the station'):busy?t('正在计算实时天区…','Computing the live sky…'):t('当前时刻暂无可见卫星','No visible satellites right now');
  const selectionLabel=selectedRecord?`${selectedRecord.name} · NORAD ${selectedRecord.noradId}`:'—';

  return <section className="sky-simulator instrument-surface" aria-labelledby="sky-title" aria-busy={busy}>
    <div className="sky-stage">
      <div className="sky-corner sky-corner-tl">
        <header className="sky-header"><h2 id="sky-title">{t(`${city}站天区`,`${city} sky plot`)}</h2>
          <p>{Number.isFinite(lat)&&Number.isFinite(lon)?Math.abs(lat).toFixed(3)+(lat<0?'° S':'° N')+' / '+Math.abs(lon).toFixed(3)+(lon<0?'° W':'° E'):t('待设置观测位置','Set station coordinates')}</p>
        </header>
      </div>
      <div className="sky-corner sky-corner-tr">
        <div className="sky-readout">
          <span className="sky-live"><i/>{live?t('实时','LIVE'):t('星历时刻','EPHEMERIS')}</span>
          <span className="sky-elevation"><Radio size={12}/> {t('仰角 ≥','Elevation ≥')} {angle}°</span>
          <strong>{countLabel}<small> {t('颗可见','visible')}</small></strong>
          <time>{now>0?formatTime(clock,true,locale)+t(' CST',' UTC+8'):t('正在同步…','Syncing…')}</time>
        </div>
      </div>
      <svg className="sky-projection" viewBox="-172 -157 344 314" role="img"
      onClick={()=>setChosen(null)}
      aria-label={t(`${city}站卫星方位与仰角，图心为天顶，外圈为地平线`,`Satellite azimuth and elevation at ${city}. Zenith is at the center and the horizon is the outer ring.`)}>
      <defs>
        <radialGradient id="sky-rim"><stop offset="0" stopColor="var(--palette-primary)" stopOpacity=".12"/><stop offset=".89" stopColor="var(--palette-primary)" stopOpacity=".04"/><stop offset="1" stopColor="var(--palette-secondary)" stopOpacity=".1"/></radialGradient>
        <linearGradient id="sky-sweep-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--palette-primary)" stopOpacity=".24"/><stop offset="1" stopColor="var(--palette-primary)" stopOpacity="0"/></linearGradient>
      </defs>
      <circle r={radius} fill="url(#sky-rim)"/>
      <g className="sky-radar" aria-hidden="true">
        <circle className="sky-radar-pulse" r={radius*.96} stroke="var(--palette-primary)" strokeOpacity=".16"/>
        <circle className="sky-radar-pulse" r={radius*.96} stroke="var(--palette-primary)" strokeOpacity=".12" style={{animationDelay:'-2.8s'}}/>
        <circle className="sky-scan-ring" r={radius*.82} stroke="var(--palette-primary)" strokeOpacity=".28"/>
        <circle className="sky-scan-ring" r={radius*.58} stroke="var(--palette-primary)" strokeOpacity=".22" style={{animationDelay:'-2.4s'}}/>
        <circle className="sky-scan-ring" r={radius*.32} stroke="var(--palette-primary)" strokeOpacity=".18" style={{animationDelay:'-4.8s'}}/>
        <g className="sky-sweep">
          <circle r={radius} fill="none" stroke="none"/>
          <path d={sweepPath} fill="url(#sky-sweep-fill)"/>
          <line x1="0" y1="0" x2="0" y2={-radius} stroke="var(--palette-accent)" strokeOpacity=".5" strokeWidth=".7"/>
        </g>
      </g>
      {bearings.map(b=><line key={b} x1="0" y1="0" x2={(radius*Math.sin(b)).toFixed(3)} y2={(radius*Math.cos(b)).toFixed(3)} stroke="var(--palette-muted)" strokeOpacity=".13" strokeWidth=".6"/>)}
      {rings.map(el=><circle key={el} r={radius*(1-el/90)} fill="none" stroke="var(--palette-primary)" strokeOpacity={el===0?.46:.24} strokeWidth=".7"/>)}
      <circle r={radius*(1-angle/90)} fill="none" stroke="var(--palette-accent)" strokeOpacity=".7" strokeWidth=".8" strokeDasharray="2 4"/>
      <g fill="var(--palette-text)" fontSize="9" fontFamily="Consolas, monospace" textAnchor="middle"><text y="-137">N</text><text x="139" y="3">E</text><text y="143">S</text><text x="-139" y="3">W</text></g>
      <g fill="var(--palette-muted)" fontSize="6.5"><text x="4" y="-84">30°</text><text x="4" y="-42">60°</text></g>
      {passes.map((pass,index)=>{
        if(pass===currentPass)return null;
        return <g key={`pass-${index}`} className="sky-pass-ghost">{splitSegments(pass.samples,sample=>sample.elevation>=angle).map((group,groupIndex)=><path key={groupIndex} d={toPath(group)}/>)}</g>;
      })}
      {currentPass&&<g className="sky-pass">
        {splitSegments(currentPass.samples,sample=>sample.elevation>=angle).map((group,index)=><path key={`above-${index}`} className="sky-pass-line" d={toPath(group)}/>)}
        {splitSegments(currentPass.samples,sample=>sample.elevation>=0&&sample.elevation<angle).map((group,index)=><path key={`below-${index}`} className="sky-pass-lead" d={toPath(group)}/>)}
        {entryPoint&&<g transform={`translate(${entryPoint.x.toFixed(2)},${entryPoint.y.toFixed(2)})`}><circle r="2.8" className="sky-pass-marker"/><text x="5" y="-4" className="sky-pass-label">{t('入','IN')}</text></g>}
        {exitPoint&&<g transform={`translate(${exitPoint.x.toFixed(2)},${exitPoint.y.toFixed(2)})`}><circle r="2.8" className="sky-pass-marker"/><text x="5" y="-4" className="sky-pass-label">{t('出','OUT')}</text></g>}
      </g>}
      {points.map(point=>{
        const active=point.id===chosen;
        const className=['sky-sat',active?'is-active':point.trend==='entering'?'is-entering':point.trend==='exiting'?'is-exiting':''].filter(Boolean).join(' ');
        return <g key={point.id} className={className} role="button" tabIndex={0} aria-pressed={active}
          aria-label={`${point.name} · ${point.elevation.toFixed(1)}°`}
          onClick={event=>{event.stopPropagation();setChosen(active?null:point.id);}}
          onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();setChosen(active?null:point.id);}}}>
          <circle className="sky-sat-hit" cx={point.x} cy={point.y} r="8"/>
          <circle className="sky-sat-dot" cx={point.x} cy={point.y} r={active?3.8:1.55}>
            <title>{point.name} · {point.elevation.toFixed(1)}°</title>
          </circle>
        </g>;
      })}
      {selectedPoint&&<g className="sky-reticle" style={{transform:`translate(${selectedPoint.x}px,${selectedPoint.y}px)`}} fill="none" stroke="var(--palette-accent)"><circle r="8" opacity=".9"/><path d="M 0 0 l 14 -18 h 14" opacity=".7" strokeWidth=".65"/></g>}
      <path d="M -4 0 H 4 M 0 -4 V 4" stroke="var(--palette-secondary)" strokeWidth=".8"/>
      </svg>
      <div className="sky-corner sky-corner-bl">
        <div className="sky-target">
          <label htmlFor="sky-object">{t('可见卫星','Visible satellite')} <span>{selectionLabel}</span></label>
          <select id="sky-object" disabled={!points.length&&!selectedRecord} value={chosen??''} onChange={event=>setChosen(event.target.value?Number(event.target.value):null)}>
            <option value="" disabled>{points.length?t('选择一颗卫星','Select a satellite'):emptyLabel}</option>
            {chosen!==null&&selectedRecord&&!points.some(point=>point.id===chosen)&&<option value={chosen}>{selectedRecord.name} · {t('当前不可见','outside sky')}</option>}
            {points.map(point=><option key={point.id} value={point.id}>{point.name} · {point.elevation.toFixed(1)}°</option>)}
          </select>
          {selectedRecord&&<Link className="orbit-nav-button" href={'/console?sat='+selectedRecord.noradId}>{t('查看轨道','View orbit')}<ArrowUpRight size={13}/></Link>}
        </div>
      </div>
      <div className="sky-corner sky-corner-br">
        {currentPass&&selectedRecord?<div className="sky-pass-info">
          <p className="sky-pass-caption">{activePass?t('当前过境','Current pass'):t('下一次过境','Next pass')}</p>
          <div><span>{t('进入天区','Enters sky')}</span><strong>{formatTime(currentPass.start,true,locale)}</strong></div>
          <div><span>{t('离开天区','Leaves sky')}</span><strong>{formatTime(currentPass.end,true,locale)}</strong></div>
          <div><span>{t('天区内时长','Time in sky')}</span><strong>{durationLabel(currentPass.end-currentPass.start,t('分','m'),t('秒','s'))}</strong></div>
          <div><span>{t('最高仰角','Peak elevation')}</span><strong>{currentPass.maxElevation.toFixed(1)}°</strong></div>
        </div>:selectedRecord?<p className="sky-pass-empty">{t('未来 6 小时内没有高于最低仰角的过境。','No pass above the elevation mask in the next 6 hours.')}</p>:<p className="sky-pass-empty">{t('点击卫星查看过境轨迹与进出时刻。','Select a satellite to view its pass track and times.')}</p>}
      </div>
      <div className="sky-legend" aria-hidden="true">
        <span><i className="entering"/>{t('进入','Entering')}</span>
        <span><i className="stable"/>{t('稳定','Stable')}</span>
        <span><i className="exiting"/>{t('离开','Leaving')}</span>
      </div>
    </div>
  </section>;
}
