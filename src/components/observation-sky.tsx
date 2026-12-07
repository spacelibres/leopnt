'use client';
import {useLanguage} from '@/lib/i18n';
import Link from 'next/link';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowUpRight,Pause,Play,Radio} from 'lucide-react';
import {formatTime,isFresh,observe,type Opportunity,type OrbitRecord,type Observer} from '@/lib/starlink';

type SkyPoint={id:number;name:string;elevation:number;azimuth:number;x:number;y:number};
type PassSample={t:number;x:number;y:number;elevation:number};
type OrbitPass={start:number;end:number;maxElevation:number;samples:PassSample[]};
type Props=Observer&{records:OrbitRecord[]|undefined;time:number;angle:number;city:string;minutes?:number;windows?:Opportunity[]};
const rings=[0,30,60];
const bearings=Array.from({length:12},(_,i)=>i*Math.PI/6);
const radius=125;
const sweepEnd=[radius*Math.sin(Math.PI/6),-radius*Math.cos(Math.PI/6)];
const sweepPath=`M 0 0 L 0 ${-radius} A ${radius} ${radius} 0 0 1 ${sweepEnd[0].toFixed(2)} ${sweepEnd[1].toFixed(2)} Z`;
const ANIMATION_MS=45000;

function skySample(record:OrbitRecord,time:number,station:Observer):PassSample|null{
  const state=observe(record,time,station);
  if(!state)return null;
  const distance=radius*(1-state.elevation/90);
  const az=state.azimuth*Math.PI/180;
  return {t:time,elevation:state.elevation,x:distance*Math.sin(az),y:-distance*Math.cos(az)};
}

function toPath(samples:PassSample[]){
  return samples.map((s,i)=>`${i?'L':'M'} ${s.x.toFixed(2)} ${s.y.toFixed(2)}`).join(' ');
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

function scanIntervals(record:OrbitRecord,start:number,end:number,minElevation:number,station:Observer){
  const intervals:{start:number;end:number;maxElevation:number}[]=[];
  let opened:number|null=null,peak=0,lastVisible=start;
  for(let time=start;time<=end;time+=5000){
    const sample=skySample(record,time,station);
    const visible=sample!==null&&sample.elevation>=minElevation;
    if(visible){
      if(opened===null){opened=time;peak=0;}
      peak=Math.max(peak,sample.elevation);
      lastVisible=time;
    }else if(opened!==null){
      intervals.push({start:opened,end:lastVisible,maxElevation:peak});
      opened=null;
    }
  }
  if(opened!==null)intervals.push({start:opened,end:lastVisible,maxElevation:peak});
  return intervals;
}

function buildPasses(record:OrbitRecord,windows:Opportunity[]|undefined,start:number,duration:number,minElevation:number,station:Observer){
  const end=start+duration;
  const known=(windows??[])
    .filter(window=>window.noradId===record.noradId&&window.end>start&&window.start<end)
    .map(window=>({start:Math.max(start,window.start),end:Math.min(end,window.end),maxElevation:window.maxElevation}));
  const intervals=known.length?known:scanIntervals(record,start,end,minElevation,station);
  return intervals.map(interval=>{
    const from=Math.max(start,interval.start-180000),to=Math.min(end,interval.end+180000);
    const samples:PassSample[]=[];
    for(let time=from;time<=to;time+=3000){
      const sample=skySample(record,time,station);
      if(sample&&sample.elevation>=0)samples.push(sample);
    }
    for(const time of [interval.start,interval.end]){
      const sample=skySample(record,time,station);
      if(sample&&sample.elevation>=0)samples.push(sample);
    }
    samples.sort((a,b)=>a.t-b.t);
    return {...interval,samples:samples.filter((sample,index)=>index===0||sample.t!==samples[index-1].t)};
  }).sort((a,b)=>a.start-b.start);
}

function durationLabel(ms:number,unitMin:string,unitSec:string){
  const total=Math.max(0,Math.round(ms/1000));
  const minutes=Math.floor(total/60);
  const seconds=total%60;
  return `${minutes}${unitMin} ${seconds}${unitSec}`;
}

export function ObservationSky({records,time,angle,city,lat,lon,height,minutes,windows}:Props){
  const {locale,t}=useLanguage();
  const ready=Number.isFinite(time)&&Math.abs(lat)<=90&&Math.abs(lon)<=180&&Number.isFinite(height)&&height>=-500&&height<=10000;
  const duration=Math.max(60000,(Number.isFinite(minutes)&&(minutes??0)>0?minutes!:60)*60000);
  const [clock,setClock]=useState(time);
  const [points,setPoints]=useState<SkyPoint[]>([]);
  const [chosen,setChosen]=useState<number|null>(null);
  const [seedIds,setSeedIds]=useState<Set<number>|null>(null);
  const [busy,setBusy]=useState(false);
  const [playing,setPlaying]=useState(true);
  const clockRef=useRef(time);
  const playingRef=useRef(true);
  clockRef.current=clock;
  playingRef.current=playing;

  const recordMap=useMemo(()=>{
    const map=new Map<number,OrbitRecord>();
    for(const record of records??[])map.set(record.noradId,record);
    return map;
  },[records]);

  useEffect(()=>{
    clockRef.current=time;
    setClock(time);
    setChosen(null);
  },[time,lat,lon,height,angle]);

  useEffect(()=>{
    setPlaying(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  },[time,lat,lon,height,angle]);

  useEffect(()=>{
    if(!ready||!records)return;
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    let frame=0,last=performance.now(),lastEmit=0;
    const speed=duration/ANIMATION_MS;
    const step=(now:number)=>{
      const delta=Math.min(now-last,120);
      last=now;
      if(playingRef.current){
        let next=clockRef.current+delta*speed;
        if(next>time+duration)next=time;
        clockRef.current=next;
        if(now-lastEmit>70){lastEmit=now;setClock(next);}
      }
      frame=requestAnimationFrame(step);
    };
    frame=requestAnimationFrame(step);
    return ()=>cancelAnimationFrame(frame);
  },[ready,records,time,duration]);

  useEffect(()=>{
    setSeedIds(null);
    if(!records||!ready){setBusy(false);return;}
    if(windows&&windows.length){setBusy(false);return;}
    setBusy(true);
    let cancelled=false,cursor=0;
    const ids=new Set<number>();
    const station={lat,lon,height};
    let timer=window.setTimeout(batch,60);
    function batch(){
      if(cancelled||!records)return;
      const end=Math.min(cursor+320,records.length);
      for(;cursor<end;cursor++){
        const record=records[cursor];
        if(!isFresh(record,time))continue;
        const state=observe(record,time,station);
        if(state&&state.elevation>=angle)ids.add(record.noradId);
      }
      if(cursor<records.length)timer=window.setTimeout(batch,0);
      else{setSeedIds(ids);setBusy(false);}
    }
    return ()=>{cancelled=true;window.clearTimeout(timer);};
  },[records,ready,time,angle,lat,lon,height,windows]);

  const windowIds=useMemo(()=>{
    if(!windows||!windows.length)return null;
    const ids=new Set<number>();
    for(const window of windows)if(window.start<=clock&&window.end>=clock)ids.add(window.noradId);
    return ids;
  },[windows,clock]);

  useEffect(()=>{
    if(!records||!ready||!Number.isFinite(clock)){setPoints([]);return;}
    const ids=windowIds??seedIds;
    if(!ids){setPoints([]);return;}
    const station={lat,lon,height};
    const visible:SkyPoint[]=[];
    for(const id of ids){
      const record=recordMap.get(id);
      if(!record||!isFresh(record,clock))continue;
      const state=observe(record,clock,station);
      if(!state||state.elevation<angle)continue;
      const distance=radius*(1-state.elevation/90);
      const az=state.azimuth*Math.PI/180;
      visible.push({id:record.noradId,name:record.name,elevation:state.elevation,azimuth:state.azimuth,x:distance*Math.sin(az),y:-distance*Math.cos(az)});
    }
    visible.sort((a,b)=>b.elevation-a.elevation);
    setPoints(visible);
  },[records,ready,clock,angle,lat,lon,height,windowIds,seedIds,recordMap]);

  useEffect(()=>{
    if(chosen===null&&points.length)setChosen(points[0].id);
  },[chosen,points]);

  const focusId=chosen??points[0]?.id??null;
  const selectedRecord=focusId!==null?recordMap.get(focusId):undefined;
  const selectedPoint=focusId!==null?points.find(point=>point.id===focusId):undefined;
  const passes=useMemo(()=>selectedRecord&&ready
    ?buildPasses(selectedRecord,windows,time,duration,angle,{lat,lon,height})
    :[],[selectedRecord,ready,windows,time,duration,angle,lat,lon,height]);
  const currentPass=passes.find(pass=>clock>=pass.start&&clock<=pass.end)??passes.find(pass=>pass.start>clock)??passes[passes.length-1];
  const entry=currentPass?.samples.find(sample=>sample.elevation>=angle);
  const exit=currentPass?[...currentPass.samples].reverse().find(sample=>sample.elevation>=angle):undefined;

  const displayClock=Number.isFinite(clock)?clock:time;
  const countLabel=!records||!ready?'—':busy?'…':points.length.toLocaleString(locale);
  const emptyLabel=!records?t("等待本地星历","Waiting for the catalog"):!ready?t("请检查观测位置和开始时间","Check the station and start time"):busy?t("正在计算天区…","Computing sky positions…"):t("此场景暂无可见卫星","No visible satellites at this time");
  const selectionLabel=selectedRecord?`NORAD ${selectedRecord.noradId}`:'—';
  const rangeValue=Number.isFinite(clock)&&Number.isFinite(time)?Math.max(0,Math.min(duration,clock-time)):0;

  return <section className="sky-simulator instrument-surface" aria-labelledby="sky-title" aria-busy={busy}>
    <header className="sky-header"><h2 id="sky-title">{t(`${city}站天区`,`${city} sky plot`)}</h2>
      <p>{Number.isFinite(lat)&&Number.isFinite(lon)?Math.abs(lat).toFixed(3)+(lat<0?'° S':'° N')+' / '+Math.abs(lon).toFixed(3)+(lon<0?'° W':'° E'):t("待设置观测位置","Set station coordinates")}</p>
    </header>
    <svg className="sky-projection" viewBox="-172 -157 344 314" role="img" aria-label={t(`${city}站卫星方位与仰角，图心为天顶，外圈为地平线`,`Satellite azimuth and elevation at ${city}. Zenith is at the center and the horizon is the outer ring.`)}>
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
        {entry&&<g transform={`translate(${entry.x.toFixed(2)},${entry.y.toFixed(2)})`}><circle r="2.8" className="sky-pass-marker"/><text x="5" y="-4" className="sky-pass-label">{t('入','IN')}</text></g>}
        {exit&&<g transform={`translate(${exit.x.toFixed(2)},${exit.y.toFixed(2)})`}><circle r="2.8" className="sky-pass-marker"/><text x="5" y="-4" className="sky-pass-label">{t('出','OUT')}</text></g>}
      </g>}
      {points.map(point=>{
        const active=point.id===focusId;
        return <g key={point.id} className="sky-sat" role="button" tabIndex={0} aria-pressed={active}
          aria-label={`${point.name} · ${point.elevation.toFixed(1)}°`}
          onClick={()=>{setChosen(point.id);setPlaying(false);}}
          onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();setChosen(point.id);setPlaying(false);}}}>
          <circle className="sky-sat-hit" cx={point.x} cy={point.y} r="8"/>
          <circle className={active?'sky-sat-dot is-active':'sky-sat-dot'} cx={point.x} cy={point.y} r={active?3.8:1.55} fill={active?'var(--palette-accent)':'var(--palette-primary)'} opacity={active?1:.78}>
            <title>{point.name} · {point.elevation.toFixed(1)}°</title>
          </circle>
        </g>;
      })}
      {selectedPoint&&<g className="sky-reticle" style={{transform:`translate(${selectedPoint.x}px,${selectedPoint.y}px)`}} fill="none" stroke="var(--palette-accent)"><circle r="8" opacity=".9"/><path d="M 0 0 l 14 -18 h 14" opacity=".7" strokeWidth=".65"/></g>}
      <path d="M -4 0 H 4 M 0 -4 V 4" stroke="var(--palette-secondary)" strokeWidth=".8"/>
    </svg>
    <div className="sky-readout">
      <span className="sky-elevation"><Radio size={12}/> {t("仰角 ≥","Elevation ≥")} {angle}°</span>
      <strong>{countLabel}<small> {t("颗可见","visible")}</small></strong>
      <time>{ready&&Number.isFinite(displayClock)?formatTime(displayClock,true,locale)+t(' CST',' UTC+8'):t("请设置开始时间","Set a start time")}</time>
    </div>
    <div className="sky-timeline">
      <button type="button" className="sky-play" onClick={()=>setPlaying(value=>!value)}
        aria-label={playing?t('暂停天区动画','Pause sky animation'):t('播放天区动画','Play sky animation')}>
        {playing?<Pause size={12}/>:<Play size={12}/>}
      </button>
      <input type="range" min={0} max={duration} step={1000} value={rangeValue}
        aria-label={t('天区时间轴','Sky timeline')}
        onChange={event=>{const next=time+Number(event.target.value);clockRef.current=next;setClock(next);setPlaying(false);}}/>
      <output>{t('窗口','Window')} {Math.round(duration/60000)} {t('分','min')}</output>
    </div>
    {currentPass&&<div className="sky-pass-info">
      <div><span>{t('进入天区','Enters sky')}</span><strong>{formatTime(currentPass.start,true,locale)}</strong></div>
      <div><span>{t('离开天区','Leaves sky')}</span><strong>{formatTime(currentPass.end,true,locale)}</strong></div>
      <div><span>{t('天区内时长','Time in sky')}</span><strong>{durationLabel(currentPass.end-currentPass.start,t('分','m'),t('秒','s'))}</strong></div>
      <div><span>{t('最高仰角','Peak elevation')}</span><strong>{currentPass.maxElevation.toFixed(1)}°</strong></div>
    </div>}
    {selectedRecord&&!currentPass&&<p className="sky-pass-empty">{t('该卫星在此分析窗口内没有高于最低仰角的过境。','This satellite has no pass above the elevation mask in this window.')}</p>}
    <div className="sky-target">
      <label htmlFor="sky-object">{t("可见卫星","Visible satellite")} <span>{selectionLabel}</span></label>
      <select id="sky-object" disabled={!selectedRecord} value={focusId??''} onChange={event=>{setChosen(Number(event.target.value));setPlaying(false);}}>
        {!selectedRecord&&<option>{emptyLabel}</option>}
        {focusId!==null&&selectedRecord&&!points.some(point=>point.id===focusId)&&<option value={focusId}>{selectedRecord.name} · {t('当前不可见','outside sky')}</option>}
        {points.map(point=><option key={point.id} value={point.id}>{point.name} · {point.elevation.toFixed(1)}°</option>)}
      </select>
      {selectedRecord&&<Link className="orbit-nav-button" href={'/console?sat='+selectedRecord.noradId}>{t("查看轨道","View orbit")}<ArrowUpRight size={13}/></Link>}
    </div>
  </section>;
}
