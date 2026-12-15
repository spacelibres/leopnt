import {computed, defineComponent, onMounted, onUnmounted, ref, useId, watchEffect, type CSSProperties} from 'vue';
import type {OrbitGroup} from '@/lib/orbit-explorer';
import type {OrbitRecord} from '@/lib/starlink';
import {localeTag, useLanguage} from '@/lib/i18n';
import './orbit-network.css';

type Props = {
  groups: OrbitGroup[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onSelectRecord?: (id: string, record: OrbitRecord) => void;
  zoom: number;
  showLabels: boolean;
  animated: boolean;
  replayOpening?: boolean;
  onZoom?: (zoom: number) => void;
};

type Point = {x: number; y: number};
const wide = {
  width: 1440, height: 900, core: {x: 707, y: 432},
  nodes: [{x: 470, y: 245}, {x: 1038, y: 355}, {x: 525, y: 657},
    {x: 776, y: 181}, {x: 986, y: 591}, {x: 313, y: 398}],
};
const narrow = {
  width: 420, height: 560, core: {x: 205, y: 265},
  nodes: [{x: 92, y: 151}, {x: 319, y: 204}, {x: 100, y: 382},
    {x: 237, y: 98}, {x: 300, y: 371}, {x: 66, y: 264}],
};
const armTips = [
  [[-181,-28],[-38,-117],[139,131],[-35,96]],
  [[155,-99],[82,77],[-152,34],[-35,-108]],
  [[-147,41],[77,91],[103,-126],[-60,-106]],
  [[-116,-51],[126,-74],[69,92],[-39,157]],
  [[159,73],[56,-94],[-165,-70],[-65,119]],
  [[-100,125],[-83,-51],[124,-89],[192,48]],
];
let playedOpening = false;
const tau = Math.PI * 2;
const clockwiseSlots = [0, 3, 1, 4, 2, 5];
const openingDuration = 3500;

function radial(radius: number, angle: number): Point {
  return {x: radius * Math.cos(angle), y: radius * Math.sin(angle)};
}
function pointString(p: Point) {
  return `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
}
function polar(radius: number, angle: number) {
  return pointString(radial(radius, angle));
}
function layoutSlots(count: number) {
  if (count === 1) return [0];
  if (count === 2) return [0, 4];
  if (count === 3) return [0, 1, 2];
  if (count === 4) return [0, 1, 2, 4];
  return [0, 1, 2, 3, 4, 5];
}

// The irregular engraved rings and lens blades give the central body a machined profile.
const vanes = Array.from({length: 52}, (_, i) => {
  const a = i * tau / 52;
  const radius = 41 + Math.sin(a * 9) * 1.4 + Math.sin(a * 5) * 1.7;
  return `M${polar(28, a)} Q${polar(36, a + .03)} ${polar(radius, a + .16)} L${polar(radius - 1, a + .198)} Q${polar(34, a + .12)} ${polar(28, a + .07)} Z`;
});
const engraving = Array.from({length: 6}, (_, j) => {
  const pts = Array.from({length: 145}, (_, i) => {
    const a = i * tau / 144, r = 29 + j * 1.65 + 1.1 * Math.sin(12 * a + j * .44) + .8 * Math.cos(5 * a);
    return polar(r, a);
  });
  return `M${pts.join('L')}Z`;
});

function SphereGradient({id, color}: {id: string; color: string}) {
  return <radialGradient id={id} color={color} cx="33%" cy="25%" r="79%">
    <stop stop-color="var(--palette-text)"/>
    <stop offset=".20" stop-color="color-mix(in srgb,currentColor 55%,var(--palette-text))"/>
    <stop offset=".46" stop-color="currentColor"/>
    <stop offset=".82" stop-color="color-mix(in srgb,currentColor 36%,var(--palette-bg))"/>
    <stop offset="1" stop-color="color-mix(in srgb,currentColor 64%,var(--palette-bg))"/>
  </radialGradient>;
}

function NetworkDefs({prefix}: {prefix: string}) {
  const id = (name: string) => `${prefix}-${name}`;
  return <defs>
    <SphereGradient id={id('core')} color="var(--palette-primary)"/>
    <SphereGradient id={id('group')} color="var(--palette-secondary)"/>
    <SphereGradient id={id('satellite')} color="var(--palette-accent)"/>
    <linearGradient id={id('metal')} x1="10%" y1="0%" x2="90%" y2="96%" color="var(--palette-primary)">
      <stop stop-color="currentColor"/><stop offset=".16" stop-color="var(--palette-text)"/>
      <stop offset=".28" stop-color="color-mix(in srgb,currentColor 55%,var(--palette-bg))"/>
      <stop offset=".46" stop-color="color-mix(in srgb,currentColor 46%,var(--palette-text))"/>
      <stop offset=".64" stop-color="var(--palette-panel)"/><stop offset=".84" stop-color="currentColor"/>
      <stop offset="1" stop-color="var(--palette-bg)"/>
    </linearGradient>
    <linearGradient id={id('glass')} x1="12%" y1="0%" x2="80%" y2="100%">
      <stop stop-color="var(--palette-text)"/><stop offset=".25" stop-color="var(--palette-muted)"/>
      <stop offset=".52" stop-color="var(--palette-panel)"/><stop offset="1" stop-color="var(--palette-muted)"/>
    </linearGradient>
    <radialGradient id={id('bloom')} color="var(--palette-primary)">
      <stop stop-color="currentColor" stop-opacity=".38"/><stop offset=".32" stop-color="currentColor" stop-opacity=".15"/>
      <stop offset="1" stop-color="currentColor" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id={id('pearlHalo')} color="var(--palette-secondary)">
      <stop stop-color="currentColor" stop-opacity=".34"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id={id('caustic')} color="var(--palette-primary)">
      <stop stop-color="currentColor" stop-opacity=".06"/><stop offset=".22" stop-color="currentColor" stop-opacity=".8"/>
      <stop offset=".66" stop-color="currentColor" stop-opacity=".44"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/>
    </linearGradient>
    <filter id={id('soft')} x="-60%" y="-220%" width="220%" height="540%" filterUnits="objectBoundingBox">
      <feGaussianBlur stdDeviation="2.15"/>
    </filter>
    <clipPath id={id('lens')}><circle r="20"/></clipPath>
  </defs>;
}

function Core({at, prefix, scale}: {at: Point; prefix: string; scale: number}) {
  const paint = (id: string) => `url(#${prefix}-${id})`;
  return <g transform={`translate(${at.x} ${at.y}) scale(${scale})`} aria-hidden="true">
    <circle r="114" fill={paint('bloom')}/>
    <circle r="48" fill="none" stroke="var(--palette-primary)" stroke-width=".65" opacity=".25" stroke-dasharray="53 9 3 10"/>
    <circle r="45.5" fill="none" stroke="var(--palette-primary)" stroke-width="1" opacity=".47" stroke-dasharray="1 3 6 3"/>
    <circle r="38" fill="var(--palette-primary)"/>
    <g fill={paint('metal')} stroke="var(--palette-text)" stroke-width=".42">{vanes.map((path,i)=><path key={i} d={path} opacity={.68+.32*Math.cos(i*.36)**2}/>)}</g>
    <g fill="none">{engraving.map((path,i)=><path key={i} d={path} stroke={i%2 ? 'var(--palette-panel)' : 'var(--palette-text)'} opacity={i%2 ? .51 : .77} stroke-width=".7"/>)}</g>
    <circle r="28.9" fill={paint('metal')} stroke="var(--palette-text)" stroke-width="1.1"/>
    <circle r="25" fill="var(--palette-bg)" stroke="var(--palette-muted)" stroke-width=".9"/>
    <circle r="22.3" fill={paint('core')} stroke="var(--palette-primary)" stroke-width="1.35"/>
    <g clip-path={paint('lens')} fill="none" opacity=".3" stroke="var(--palette-primary)" stroke-width=".65" transform="rotate(-24)">
      <ellipse cx="-3" rx="11" ry="22"/><ellipse cx="7" rx="9" ry="22"/>
      <ellipse cy="1" rx="21" ry="6"/><ellipse cy="-5" rx="21" ry="11"/>
    </g>
    <ellipse cx="-7" cy="-14" rx="7" ry="2.1" transform="rotate(-20 -7 -14)" fill="var(--palette-text)" opacity=".78"/>
    <path d="M-37,-16 A40,40 0 0 1 -16,-37" fill="none" stroke="var(--palette-text)" stroke-width="1.3"/>
    <circle cx="-24" cy="-32" r="1.4" fill="var(--palette-text)"/>
  </g>;
}

function Pearl({prefix, r, large}: {prefix: string; r: number; large?: boolean}) {
  const paint = (id: string) => `url(#${prefix}-${id})`;
  return <g aria-hidden="true">
    {large && <circle r={r*2.4} fill={paint('pearlHalo')}/>}
    <circle cy={1} r={r*1.12} fill="var(--palette-bg)" stroke="var(--palette-muted)" stroke-opacity=".52" stroke-width=".72"/>
    <circle r={r} fill={paint('glass')} stroke="var(--palette-text)" stroke-width=".65"/>
    <circle cx={r*.045} cy={-r*.035} r={r*.79} fill={paint(large?'group':'satellite')} stroke="var(--palette-bg)" stroke-opacity=".6" stroke-width=".8"/>
    <path d={`M ${-r*.7} ${-r*.27} Q ${-r*.58} ${-r*.82} 0 ${-r*.82}`} fill="none" stroke="var(--palette-text)" stroke-width={r*.09} stroke-linecap="round"/>
    <ellipse cx={-r*.27} cy={-r*.44} rx={r*.24} ry={r*.09} transform="rotate(-28)" fill="var(--palette-text)" opacity=".67"/>
  </g>;
}

// Branch tips are a deterministic sample from the real group's records. The layout encodes
// catalog membership; distances and connecting strokes aren't physical satellite links.
function branchGeometry(group: OrbitGroup, site: Point, slot: number, mobile: boolean) {
  const count = Math.min(group.records.length, mobile ? 8 : 19);
  const unit = mobile ? .41 : 1;
  const arms = armTips[slot].slice(0, count).map(([x,y],i) => {
    const length = Math.hypot(x,y);
    const side = {x:-y/length, y:x/length};
    const bend = unit * [14,-37,21,-18][(i + slot)%4];
    const tip = {x:x*unit, y:y*unit};
    const elbow = {x:tip.x*.4 + bend*side.x, y:tip.y*.4 + bend*side.y};
    return {tip, elbow, side, depth:[.60,.83,1,.74][(i+slot)%4]};
  });
  const samples = Array.from({length:count}, (_,i) => {
    const armIndex = i % arms.length;
    const arm = arms[armIndex];
    const index = Math.floor(i/arms.length);
    const total = Math.ceil((count-armIndex)/arms.length);
    const capped = index === total-1;
    const ratio = total===1 ? 1 : index/(total-1);
    const stem = {x:arm.elbow.x+(arm.tip.x-arm.elbow.x)*ratio, y:arm.elbow.y+(arm.tip.y-arm.elbow.y)*ratio};
    const noise = Math.sin((slot+3)*(i+7)*52.569);
    const depth = arm.depth * (.9 + .1*noise);
    const spread = capped ? 0 : (index%2 ? -1 : 1)*unit*(16+22*(1+noise));
    let dx = stem.x + arm.side.x*spread, dy = stem.y + arm.side.y*spread;
    if (!capped && dx>-8 && dx<(mobile?64:110) && dy>-13 && dy<20) dy += dy<2 ? -16*unit : 21*unit;
    if (mobile) dx = Math.max(12-site.x, Math.min(408-site.x,dx));
    const joint = {x:stem.x+(dx-stem.x)*.52+(capped?0:4*unit), y:stem.y+(dy-stem.y)*.57};
    const pearl = (index===0 && armIndex===(slot+1)%4) || (capped && (armIndex+slot)%3===0);
    const size = (2.2+1.45*(1+noise))*(mobile ? .8 : 1)*depth;
    const record = group.records[Math.floor(i*group.records.length/count)];
    return {dx,dy,stem,joint,record,pearl,size,depth,index};
  });
  return {arms,samples};
}

function PrimaryRay({from, to, slot, delay, prefix, onSelect}: {from: Point; to: Point; slot: number; delay: number; prefix: string; onSelect: () => void}) {
  const dx = to.x - from.x, dy = to.y - from.y, length = Math.hypot(dx,dy);
  const angle = Math.atan2(dy,dx) * 180 / Math.PI, bright = slot % 3 !== 1;
  return <g transform={`translate(${from.x} ${from.y}) rotate(${angle})`} aria-hidden="true" style={{'--on-wave-delay':`${delay}ms`} as CSSProperties}>
    <g class="on-ray-ink">
    {bright && <>
      <path d={`M 0 -1.3 Q ${length*.52} -5 ${length} 0 Q ${length*.28} 5.4 0 1.5 Z`} fill={`url(#${prefix}-caustic)`} filter={`url(#${prefix}-soft)`}/>
      <path d={`M 0 -.7 Q ${length*.52} -2 ${length} 0 Q ${length*.26} 2.8 0 .7 Z`} fill={`url(#${prefix}-caustic)`}/>
    </>}
    <path d={`M 0 0 H ${length}`} fill="none" stroke={bright ? 'var(--palette-primary)' : 'var(--palette-secondary)'} stroke-width={bright ? 1.17 : 1.23} opacity={bright ? .86 : .69}/>
    <circle class="on-wave-front" cx={length} r="2.6" fill="var(--palette-text)"/>
    <g style={{'--on-length': `${length}px`, '--on-time': `${7+slot*.91}s`, '--on-delay': `-${2+slot*1.7}s`} as CSSProperties}>
      <g class="on-particle"><path d="M-12 0H0" stroke={bright?'var(--palette-primary)':'var(--palette-secondary)'} stroke-width="1.45"/><circle r="1.65" fill="var(--palette-text)"/></g>
    </g>
    </g>
    <path d={`M 0 0 H ${length}`} class="on-link-hit" fill="none" stroke="transparent" stroke-width="13" onClick={onSelect}/>
  </g>;
}

export const OrbitNetwork = defineComponent((props: Props) => {
  const language = useLanguage();
  const numberFormat = computed(() => new Intl.NumberFormat(localeTag(language.locale)));
  const svg = ref<SVGSVGElement | null>(null);
  const prefix = `on-${useId().replace(/[^a-zA-Z0-9_-]/g,'')}`;
  const mobile = ref(false);
  const opening = ref(Boolean((props.replayOpening || !playedOpening) && props.animated));
  const cleanups: (() => void)[] = [];
  onUnmounted(() => { for (const cleanup of cleanups) cleanup(); });
  watchEffect(onCleanup => {
    playedOpening = true;
    if (!props.animated || props.selectedId) {
      opening.value = false;
      return;
    }
    if (!opening.value) return;
    const timer = window.setTimeout(() => { opening.value = false; }, openingDuration);
    onCleanup(() => window.clearTimeout(timer));
  });
  onMounted(() => {
    const el = svg.value;
    if (!el) return;
    const resize = new ResizeObserver(([entry]) => {
      const {width, height} = entry.contentRect;
      mobile.value = width < 690 && width < height * 1.5;
    });
    resize.observe(el);
    const wheel = (event: WheelEvent) => {
      // A plain wheel must scroll the page. Zoom only with Ctrl/Cmd (or trackpad pinch).
      if (!(event.ctrlKey || event.metaKey) || Math.abs(event.deltaY) < 1) return;
      event.preventDefault();
      const factor = Math.exp(-Math.sign(event.deltaY)*Math.min(Math.abs(event.deltaY)*.0016,.12));
      props.onZoom?.(Math.max(.65, Math.min(2,props.zoom * factor)));
    };
    el.addEventListener('wheel',wheel,{passive:false});
    cleanups.push(() => {
      resize.disconnect();
      el.removeEventListener('wheel', wheel);
    });
  });
  const branches = computed(() => {
    const {groups} = props;
    const layout = mobile.value ? narrow : wide;
    const slots = layoutSlots(groups.length);
    const openingOrder = clockwiseSlots.filter(slot => slots.includes(slot));
    return groups.slice(0, 6).map((group,i) => {
      const slot = slots[i], site = layout.nodes[slot];
      const delay = 110 + openingOrder.indexOf(slot) * 440;
      return {group, slot, site, delay, ...branchGeometry(group,site,slot,mobile.value)};
    });
  });
  return () => {
    const {t} = language;
    const {selectedId, onSelect, onSelectRecord, zoom, showLabels, animated} = props;
    const layout = mobile.value ? narrow : wide;
    const selected = branches.value.find(({group})=>group.id===selectedId);
    const mag = zoom * (selected ? 1.85 : 1), cx = layout.core.x, cy = layout.core.y;
    const tx = cx*(1-mag) + (selected ? (cx-selected.site.x)*mag*.91 : 0);
    const ty = cy*(1-mag) + (selected ? (cy-selected.site.y)*mag*.91 : 0);
    function selectSample(id: string, record: OrbitRecord) {
      if (onSelectRecord) onSelectRecord(id,record);
      else onSelect(id);
    }
    const viewBox = mobile.value ? `0 0 ${layout.width} ${layout.height}` : '42 62 1356 774';
    return <svg ref={svg} viewBox={viewBox} onFocusin={() => {opening.value = false;}}
      class={`orbit-network${animated?' on-animated':''}${opening.value && animated && !selected?' on-opening':''}${selected?' on-diving':''}`} role="group" aria-label={t('Starlink 星座轨道倾角分组关系图', 'Starlink constellation grouped by orbital inclination')}>
      <NetworkDefs prefix={prefix}/>
      <g class="on-camera" style={{transform:`translate(${tx}px,${ty}px) scale(${mag})`}}>
        {branches.value.map(({group,slot,site,delay})=><PrimaryRay key={group.id} from={layout.core} to={site} slot={slot} delay={delay} prefix={prefix} onSelect={()=>onSelect(group.id)}/>)}
        {branches.value.map(({group,slot,site,delay,arms,samples})=><g key={group.id} transform={`translate(${site.x} ${site.y})`} class={`on-branch${selectedId && selectedId!==group.id?' on-muted':''}`}
          style={{'--on-wave-delay':`${delay}ms`} as CSSProperties}
          onKeydown={e=>{
            if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) return;
            const targets = Array.from((e.currentTarget as SVGGElement).querySelectorAll<SVGGElement>('.on-portal, .on-sample'));
            const current = targets.indexOf(document.activeElement as unknown as SVGGElement);
            const delta = e.key==='ArrowLeft' || e.key==='ArrowUp' ? -1 : 1;
            e.preventDefault();
            targets[(current+delta+targets.length)%targets.length]?.focus();
          }}>
          {arms.map(({elbow,tip,depth},i)=><g key={i} opacity={depth} aria-hidden="true" style={{'--on-arm-offset':`${i*40}ms`} as CSSProperties}>
            <path class="on-arm" pathLength="1" d={`M0 0 L${pointString(elbow)} L${pointString(tip)}`} fill="none" stroke="var(--palette-secondary)" stroke-opacity=".64" stroke-width={.68+depth*.48}/>
          </g>)}
          {samples.map(({dx,dy,stem,joint,record,pearl,size,depth,index},i)=>{
            const tipOffset = 530 + index*70 + (i%4)*35;
            return <g key={record.noradId} class="on-sample" role="button" tabindex={-1}
              aria-label={t(`查看 ${record.name}，NORAD ${record.noradId}`, `View ${record.name}, NORAD ${record.noradId}`)}
              onClick={()=>selectSample(group.id,record)} onKeydown={e=>{
                if(e.key==='Enter' || e.key===' '){e.preventDefault();selectSample(group.id,record);}
              }}
              style={{'--on-tip-offset':`${tipOffset}ms`,'--on-shift-x':`${-dx*.12}px`,'--on-shift-y':`${-dy*.12}px`} as CSSProperties}>
              <title>{record.name} · NORAD {record.noradId}</title>
              <path class="on-twig" pathLength="1" d={`M${pointString(stem)} L${pointString(joint)} L${dx} ${dy}`} fill="none" stroke="var(--palette-accent)" opacity={depth*.6} stroke-width={pearl ? .98 : .78}/>
              {!mobile.value && index===1 && <circle class="on-tip-ink" cx={stem.x} cy={stem.y} r="1.5" fill="var(--palette-accent)" opacity={depth}/>}
              <g transform={`translate(${dx} ${dy})`}>
                <g class="on-tip-ink" opacity={.72+depth*.28}>
                {pearl ? <Pearl prefix={prefix} r={mobile.value ? 4.8 : 5.6 + depth*3.6}/> : <>
                  <circle r={size+2.4} fill={`url(#${prefix}-satellite)`} opacity=".09"/>
                  <circle r={size} fill={`url(#${prefix}-satellite)`} stroke="var(--palette-text)" stroke-opacity=".46" stroke-width=".5"/>
                </>}
                {showLabels && !mobile.value && (i===0 || i===7) && <text class="on-id" x="7" y="-4">{record.noradId}</text>}
                </g>
                <circle class="on-tip-focus" r={mobile.value ? 10 : 14} fill="none" stroke="var(--palette-primary)" stroke-dasharray="3 3"/>
                <circle r={mobile.value ? 13 : 12} fill="transparent"/>
              </g>
            </g>;
          })}
          <g role="button" tabindex={0} aria-label={t(`${group.label}，${group.count} 颗卫星，查看轨道组`, `Explore the ${group.label} group, ${numberFormat.value.format(group.count)} ${group.count === 1 ? 'satellite' : 'satellites'}`)} aria-pressed={selectedId===group.id} class="on-portal" onClick={()=>onSelect(group.id)} onKeydown={e=>{
            if(e.key==='Enter' || e.key===' '){e.preventDefault();onSelect(group.id);}
          }}>
            <circle class="on-focus" r={mobile.value ? 15 : 24} fill="none" stroke="var(--palette-primary)" stroke-dasharray="4 4"/>
            <Pearl prefix={prefix} r={mobile.value?8.2:15.2 - slot*.26} large/>
            {showLabels && <g class="on-label" transform={`translate(${mobile.value?12:24} ${mobile.value?-2:-3})`}>
              <text class="on-name" style={{fontSize:mobile.value ? '13.4px' : '16px'}}>{group.label}</text>
              <text y={mobile.value ? 13 : 18} class="on-count" style={{fontSize:mobile.value ? '10.9px' : '11.9px'}}>{numberFormat.value.format(group.count)} {t('颗', group.count === 1 ? 'satellite' : 'satellites')}</text>
            </g>}
            <rect x="-22" y="-24" width={showLabels ? (mobile.value ? 92 : 150) : 46} height="48" fill="transparent"/>
          </g>
        </g>)}
        <Core at={layout.core} prefix={prefix} scale={mobile.value ? .53 : 1}/>
        {showLabels && <g class="on-label on-core-label" transform={`translate(${cx+(mobile.value?29:52)} ${cy+(mobile.value?2:3)})`} aria-hidden="true">
          <text class="on-core-name" style={{fontSize:mobile.value?'12.2px':'19.8px'}}>Starlink</text>
          <text class="on-core-caption" y={mobile.value?12:15} style={{fontSize:mobile.value?'6.9px':'8.7px'}}>CONSTELLATION</text>
        </g>}
      </g>
    </svg>;
  };
}, {name: 'OrbitNetwork', props: ['groups', 'selectedId', 'onSelect', 'onSelectRecord', 'zoom', 'showLabels', 'animated', 'onZoom', 'replayOpening']});
