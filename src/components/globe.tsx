'use client';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {EARTH_RADIUS,scenePosition,surfacePosition,isFresh,type OrbitRecord} from '@/lib/starlink';
import {useTheme} from './theme-provider';
import {useLanguage} from '@/lib/i18n';

type Props={time:number;records:OrbitRecord[];selected:number|null;showOrbits:boolean;zoom:number;onSelect:(id:number)=>void;interactive?:boolean;pageScroll?:boolean;sample?:number;station?:{lat:number;lon:number}|null};
export function Globe(props: Props) {
  const {t}=useLanguage();
  const {palette}=useTheme();
  const colors=useRef(palette.colors);
  colors.current=palette.colors;
  const container = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  const [state,setState] = useState<'loading'|'ready'|'fallback'>('loading');
  useEffect(()=>{latest.current=props;},[props]);
  useEffect(()=>{
    const host=container.current; if(!host)return;
    let renderer:THREE.WebGLRenderer;
    const rawDpr=window.devicePixelRatio||1;
    const dpr=Math.min(rawDpr,1.35);
    try {renderer=new THREE.WebGLRenderer({antialias:rawDpr<1.5,alpha:true,powerPreference:'low-power'});} catch {setState('fallback');return;}
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x000000,0);
    host.appendChild(renderer.domElement);
    renderer.domElement.setAttribute('aria-hidden','true');
    const scene=new THREE.Scene();
    const camera=new THREE.PerspectiveCamera(40,1,0.1,100);
    camera.position.copy(new THREE.Vector3(...surfacePosition(24,108,3.8)));
    const controls=new OrbitControls(camera,renderer.domElement);
    const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
    controls.enablePan=false;
    controls.minDistance=1.5;
    controls.maxDistance=9;
    // Wheel zoom is intentionally disabled: it captures page scrolling over the
    // large hero globe. Zoom stays available through the +/- buttons.
    controls.enableZoom=false;
    controls.autoRotateSpeed=0.18;
    const ambient=new THREE.AmbientLight(0xffffff,1.6);scene.add(ambient);
    const light=new THREE.DirectionalLight(0xffffff,1.8);light.position.set(-3,4,-5);scene.add(light);
    const earthMaterial=new THREE.MeshPhongMaterial({shininess:26});
    // The map contains coverage masks. Changing the three color uniforms recolors
    // the existing texture without rasterizing coastlines or uploading it again.
    const earthTones={
      oceanColor:{value:new THREE.Color()},
      landColor:{value:new THREE.Color()},
      detailColor:{value:new THREE.Color()},
    };
    earthMaterial.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,earthTones);
      shader.fragmentShader=`uniform vec3 oceanColor, landColor, detailColor;\n${shader.fragmentShader}`
        .replace('#include <map_fragment>',`
          diffuseColor.rgb = oceanColor;
          #ifdef USE_MAP
            vec3 coverage = texture2D(map, vMapUv).rgb;
            diffuseColor.rgb = mix(oceanColor, landColor, coverage.r);
            diffuseColor.rgb = mix(diffuseColor.rgb, detailColor, max(coverage.g, coverage.b));
          #endif
        `);
    };
    const earth=new THREE.Mesh(new THREE.SphereGeometry(1,48,32),earthMaterial);scene.add(earth);
    const atmosphere=new THREE.Mesh(new THREE.SphereGeometry(1.035,32,24),new THREE.ShaderMaterial({
      vertexShader:'varying vec3 vNormal; varying vec3 vPosition; void main(){ vNormal=normalize(normalMatrix*normal); vec4 pos=modelViewMatrix*vec4(position,1.); vPosition=pos.xyz; gl_Position=projectionMatrix*pos; }',
      uniforms:{uGlow:{value:new THREE.Color(colors.current.primary)}},
      fragmentShader:'uniform vec3 uGlow; varying vec3 vNormal; varying vec3 vPosition; void main(){float glow=pow(1.-abs(dot(normalize(vNormal),normalize(-vPosition))),3.); gl_FragColor=vec4(uGlow,glow*.65);}',
      transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,
    }));scene.add(atmosphere);
    const grid=new THREE.Group();
    const gridMat=new THREE.LineBasicMaterial({transparent:true,opacity:0.28});
    for(let lat=-60;lat<=60;lat+=30){const points=Array.from({length:181},(_,j)=>new THREE.Vector3(...surfacePosition(lat,j*2,1.003)));grid.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),gridMat));}
    for(let lon=0;lon<360;lon+=30){const points=Array.from({length:181},(_,j)=>new THREE.Vector3(...surfacePosition(j-90,lon,1.003)));grid.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),gridMat));}scene.add(grid);
    const abort=new AbortController();
    let landTexture:THREE.CanvasTexture|undefined;
    fetch('/land.json',{signal:abort.signal}).then(r=>r.json()).then((polygons:number[][][][])=>{
      if(abort.signal.aborted)return;
      const canvas=document.createElement('canvas');
      canvas.width=1024;canvas.height=512;
      const ctx=canvas.getContext('2d');
      if(!ctx)return;
      const paths=new Path2D();
      for(const polygon of polygons)for(const ring of polygon){
        let prev:number|undefined;
        ring.forEach(([lon,lat],i)=>{const x=(lon+180)/360*canvas.width,y=(90-lat)/180*canvas.height; if(i===0||prev===undefined||Math.abs(x-prev)>canvas.width/2)paths.moveTo(x,y);else paths.lineTo(x,y);prev=x;});paths.closePath();
      }
      ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle='#f00';ctx.fill(paths,'evenodd');
      ctx.strokeStyle='#00f';ctx.lineWidth=.55;ctx.stroke(paths);
      landTexture=new THREE.CanvasTexture(canvas);
      earthMaterial.map=landTexture;earthMaterial.needsUpdate=true;
    }).catch((error)=>{if(error.name!=='AbortError')console.warn('本地地理轮廓未载入，使用网格地球。');});
    const records=props.records;
    const sample=Math.max(1,Math.floor(props.sample??1));
    const displayRecords=sample>1?records.filter((_,index)=>index%sample===0):records;
    const recordById=new Map(records.map(record=>[record.noradId,record]));
    const positions=new Float32Array(displayRecords.length*3);
    const dotsGeo=new THREE.BufferGeometry();dotsGeo.setAttribute('position',new THREE.BufferAttribute(positions,3));
    const dots=new THREE.Points(dotsGeo,new THREE.PointsMaterial({size:.009,transparent:true,opacity:.85,sizeAttenuation:true}));dots.frustumCulled=false;scene.add(dots);
    const tracePositions=new Float32Array(181*3),traceGeo=new THREE.BufferGeometry();traceGeo.setAttribute('position',new THREE.BufferAttribute(tracePositions,3));traceGeo.setDrawRange(0,0);
    const trace=new THREE.Line(traceGeo,new THREE.LineBasicMaterial({transparent:true,opacity:.85}));trace.frustumCulled=false;scene.add(trace);
    const marker=new THREE.Mesh(new THREE.RingGeometry(.022,.032,32),new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));scene.add(marker);
    const stationMarker=new THREE.Mesh(new THREE.SphereGeometry(.011,12,12),new THREE.MeshBasicMaterial());stationMarker.visible=false;scene.add(stationMarker);
    const raycaster=new THREE.Raycaster();raycaster.params.Points.threshold=.009;const pointer=new THREE.Vector2();
    let tap:{id:number;x:number;y:number}|null=null;
    const down=(event:PointerEvent)=>{
      tap=event.isPrimary && event.button===0 ? {id:event.pointerId,x:event.clientX,y:event.clientY} : null;
    };
    const move=(event:PointerEvent)=>{
      if(tap?.id===event.pointerId && Math.hypot(event.clientX-tap.x,event.clientY-tap.y)>5) tap=null;
    };
    const cancelTap=()=>{tap=null;};
    const click=(event:PointerEvent)=>{
      move(event);
      if(tap?.id!==event.pointerId)return;
      tap=null;
      const box=host.getBoundingClientRect();pointer.set((event.clientX-box.left)/box.width*2-1,-(event.clientY-box.top)/box.height*2+1);raycaster.setFromCamera(pointer,camera);
      const hit=raycaster.intersectObjects([earth,dots])[0];if(hit?.object===dots&&hit.index!==undefined)latest.current.onSelect(displayRecords[hit.index].noradId);
    };
    const canvas=renderer.domElement;
    canvas.addEventListener('pointerdown',down);
    canvas.addEventListener('pointermove',move);
    canvas.addEventListener('pointerup',click);
    canvas.addEventListener('pointercancel',cancelTap);
    const resize=new ResizeObserver(()=>{const {width,height}=host.getBoundingClientRect();if(width&&height){renderer.setSize(width,height);camera.aspect=width/height;camera.updateProjectionMatrix();}});resize.observe(host);
    let onScreen=true;
    const visibility=new IntersectionObserver(entries=>{onScreen=entries[0]?.isIntersecting??true;},{rootMargin:'120px'});
    visibility.observe(host);
    let frame=0,previousZoom=latest.current.zoom,lastTime=NaN,lastSelected:number|null=null,lastTrace=NaN;let last=0,lastPalette='',lastStation='';
    const animate=(now:number)=>{
      frame=requestAnimationFrame(animate);
      if(!onScreen||document.visibilityState==='hidden')return;
      if(now-last<40)return;last=now;
      const p=latest.current;
      if(lastPalette!==colors.current.primary){
        const c=colors.current;
        const primary = new THREE.Color(c.primaryOnDark);
        const paper = new THREE.Color(c.surface);
        earthTones.oceanColor.value.set(c.deep).lerp(primary,.035);
        earthTones.landColor.value.set(c.ink).lerp(primary,.20).lerp(paper,.04);
        earthTones.detailColor.value.copy(primary).lerp(paper,.27);
        earthMaterial.specular.set(c.deep).lerp(primary,.07);
        atmosphere.material.uniforms.uGlow.value.copy(primary);
        gridMat.color.copy(primary).lerp(paper,.16);
        dots.material.color.copy(primary).lerp(paper,.45);
        trace.material.color.set(c.accent).lerp(paper,.12);
        marker.material.color.copy(trace.material.color);
        stationMarker.material.color.set(c.planetOnDark);
        renderer.domElement.dataset.palette=c.primary;
        lastPalette=c.primary;
      }
      const zoomSteps=p.zoom-previousZoom;
      if(zoomSteps!==0){
        const scale=Math.pow(.85,Math.abs(zoomSteps));
        if(zoomSteps>0)controls.dollyIn(scale);
        else controls.dollyOut(scale);
        previousZoom=p.zoom;
      }
      if(p.time!==lastTime){displayRecords.forEach((r,i)=>{const pos=isFresh(r,p.time)?scenePosition(r,p.time):null;positions[i*3]=pos?pos[0]/EARTH_RADIUS:0;positions[i*3+1]=pos?pos[1]/EARTH_RADIUS:0;positions[i*3+2]=pos?pos[2]/EARTH_RADIUS:0;});dotsGeo.attributes.position.needsUpdate=true;lastTime=p.time;}
      const stationKey=p.station?`${p.station.lat.toFixed(4)},${p.station.lon.toFixed(4)}`:'';
      if(stationKey!==lastStation){
        lastStation=stationKey;
        stationMarker.visible=Boolean(p.station);
        if(p.station)stationMarker.position.set(...surfacePosition(p.station.lat,p.station.lon,1.012));
      }
      const selected=p.selected===null?undefined:recordById.get(p.selected),selectedPosition=selected&&isFresh(selected,p.time)?scenePosition(selected,p.time):null;
      marker.visible=Boolean(selectedPosition);if(selectedPosition){marker.position.set(...selectedPosition).divideScalar(EARTH_RADIUS);marker.lookAt(camera.position);}
      trace.visible=p.showOrbits&&Boolean(selectedPosition);
      if(selected&&(lastSelected!==p.selected||Math.abs(p.time-lastTrace)>30000)){
        let count=0;for(let j=0;j<=180;j++){const t=p.time+j/180*(86400000/selected.meanMotion),pos=scenePosition(selected,t);if(!pos)break;tracePositions[count*3]=pos[0]/EARTH_RADIUS;tracePositions[count*3+1]=pos[1]/EARTH_RADIUS;tracePositions[count*3+2]=pos[2]/EARTH_RADIUS;count++;}traceGeo.attributes.position.needsUpdate=true;traceGeo.setDrawRange(0,count);lastSelected=p.selected;lastTrace=p.time;
      }
      controls.autoRotate=!p.interactive&&!reducedMotion.matches;
      controls.enableDamping=!controls.autoRotate&&!reducedMotion.matches;
      controls.update();renderer.render(scene,camera);
    };frame=requestAnimationFrame(animate);setState('ready');
    return ()=>{
      abort.abort();cancelAnimationFrame(frame);resize.disconnect();visibility.disconnect();controls.dispose();
      canvas.removeEventListener('pointerdown',down);
      canvas.removeEventListener('pointermove',move);
      canvas.removeEventListener('pointerup',click);
      canvas.removeEventListener('pointercancel',cancelTap);
      scene.traverse(obj=>{if(obj instanceof THREE.Mesh||obj instanceof THREE.Line||obj instanceof THREE.Points){obj.geometry.dispose();const mats=Array.isArray(obj.material)?obj.material:[obj.material];mats.forEach((m:THREE.Material)=>m.dispose());}});
      landTexture?.dispose();renderer.dispose();canvas.remove();
    };
  },[props.records]);
  return <div className="globe-stage" ref={container} data-globe-state={state} data-globe-appearance="instrument" style={props.pageScroll?{touchAction:'pan-y'}:undefined}
    role={state==='ready'?'img':undefined} aria-label={state==='ready'?t('真实 Starlink 全量卫星点云与选中卫星 SGP4 轨迹','Starlink satellite positions and the selected satellite’s SGP4 orbit'):undefined}>
    {state==='loading'&&<div className="globe-loading" role="status"><div className="loading-orbit"/><span>{t('正在构建轨道视图','Preparing the orbital view')}</span></div>}
    {state==='fallback'&&<div className="globe-fallback"><div className="fallback-planet"/><span>{t('当前设备未启用 WebGL','WebGL is unavailable on this device.')}<br/>{t('可继续使用列表、时间轴与机会分析','You can still use the list, timeline and pass analysis.')}</span></div>}
  </div>;
}
