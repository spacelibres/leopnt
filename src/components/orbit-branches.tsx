import {computed, defineComponent, onMounted, onUnmounted, ref, useId, watch, watchPostEffect, type CSSProperties} from 'vue';
import {RouterLink} from 'vue-router';
import { ArrowLeft, ArrowUpRight, ChevronLeft, ChevronRight, X } from '@lucide/vue';
import type { OrbitGroup } from '@/lib/orbit-explorer';
import type { OrbitRecord } from '@/lib/starlink';
import {localeTag, useLanguage} from '@/lib/i18n';
import './orbit-branches.css';

type Props = {
  groups: OrbitGroup[];
  group: OrbitGroup;
  onGroup: (id: string) => void;
  selectedRecord: OrbitRecord | null;
  onSelect: (record: OrbitRecord) => void;
  onBack: () => void;
  animated: boolean;
};

const OrbitDetail = defineComponent((props: {record: OrbitRecord; onClose: () => void}) => {
  const {t} = useLanguage();
  const closeButton = ref<HTMLButtonElement | null>(null);
  onMounted(() => {
    const viewport = closeButton.value?.closest('.ob-view');
    if (viewport && viewport.clientWidth < 640) {
      closeButton.value?.focus({ preventScroll: true });
    }
  });
  return () => {
    const {record, onClose} = props;
    const epoch = new Date(record.epoch);
    const period = 1440 / record.meanMotion;
    return (
      <aside class="ob-detail" aria-label={t(`${record.name} 卫星详情`, `${record.name} satellite details`)}>
        <div class="ob-detail-heading">
          <h3>{record.name}</h3>
          <button type="button" class="orbit-nav-button ob-close ob-icon" aria-label={t('收起卫星详情', 'Close satellite details')} onClick={onClose} ref={closeButton}><X size={16} /></button>
        </div>
        <p class="ob-catalog-id">NORAD {record.noradId}</p>
        <div class="ob-angle">
          <div><span>{t('轨道倾角', 'Orbital inclination')}</span><strong>{record.inclination.toFixed(3)}°</strong></div>
          <svg viewBox="0 0 74 74" aria-hidden="true">
            <circle class="ob-angle-ring" cx="37" cy="37" r="26" />
            <path class="ob-equator" d="M3 37h68" />
            <g transform={`rotate(${-record.inclination} 37 37)`}>
              <path class="ob-vector" d="M11 37h52" /><circle cx="63" cy="37" r="2.4" fill="currentColor" />
            </g>
          </svg>
        </div>
        <dl>
          <div><dt>{t('轨道周期', 'Orbital period')}</dt><dd>{Number.isFinite(period) && period > 0 ? `${period.toFixed(2)} ${t('分钟', 'min')}` : t('未知', 'Unknown')}</dd></div>
          <div><dt>{t('平均运动', 'Mean motion')}</dt><dd>{record.meanMotion.toFixed(4)} {t('圈/天', 'rev/day')}</dd></div>
          <div class="ob-wide"><dt>{t('星历历元（UTC）', 'Orbit epoch (UTC)')}</dt><dd><time datetime={record.epoch}>{Number.isFinite(epoch.getTime()) ? epoch.toISOString().slice(0, 19).replace('T', ' ') : t('未知', 'Unknown')}</time></dd></div>
        </dl>
        <RouterLink class="orbit-nav-button ob-console-link" to={`/console?sat=${record.noradId}`}>{t('在星座控制台查看', 'Open in 3D Orbits')} <ArrowUpRight size={15} /></RouterLink>
      </aside>
    );
  };
}, {name: 'OrbitDetail', props: ['record', 'onClose']});
const GroupBranches = defineComponent((props: Props & {opening: boolean}) => {
  const language = useLanguage();
  const gradientId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const region = ref<HTMLElement | null>(null);
  const graph = ref<HTMLDivElement | null>(null);
  const directory = ref<HTMLElement | null>(null);
  const size = ref({width: 700, height: 420});
  const restoreFocus = ref<number | null>(null);
  const intro = ref(props.opening && !props.selectedRecord);
  const cleanups: (() => void)[] = [];
  onUnmounted(() => { for (const cleanup of cleanups) cleanup(); });
  onMounted(() => {
    const element = graph.value;
    if (!element) return;
    if (element.clientWidth && element.clientHeight) size.value = {width:element.clientWidth,height:element.clientHeight};
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      // In the compact detail view the diagram is temporarily hidden.
      if (width > 0 && height > 0) size.value = { width, height };
    });
    observer.observe(element);
    cleanups.push(() => observer.disconnect());
  });
  const offset = ref(props.selectedRecord ? Math.max(0, props.group.records.indexOf(props.selectedRecord)) : 0);
  const dismissed = ref<number | null>(null);
  const hovered = ref<number | null>(null);
  const detail = computed(() => props.selectedRecord?.noradId !== dismissed.value ? props.selectedRecord : null);
  const compact = computed(() => size.value.width < 620 || size.value.height < 320);
  const pageSize = computed(() => {
    const plotHeight = size.value.height - (compact.value ? 66 : 0);
    return Math.min(12, Math.max(2, Math.floor((plotHeight - 8) / 45)));
  });
  const pages = computed(() => Math.max(1, Math.ceil(props.group.count / pageSize.value)));
  const page = computed(() => Math.min(pages.value - 1, Math.floor(offset.value / pageSize.value)));
  watch([directory, compact, () => props.group.id], () => {
    const nav = directory.value;
    const active = nav?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (nav && active && compact.value) nav.scrollLeft = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
  }, {flush: 'post'});
  function changePage(next: number) {
    intro.value = false;
    dismissed.value = props.selectedRecord?.noradId ?? null;
    hovered.value = null;
    offset.value = next * pageSize.value;
  }
  function closeDetail() {
    const record = props.selectedRecord;
    if (!record) return;
    restoreFocus.value = record.noradId;
    offset.value = Math.max(0, props.group.records.indexOf(record));
    dismissed.value = record.noradId;
  }
  watchPostEffect(() => {
    if (detail.value || restoreFocus.value === null) return;
    const leaf = graph.value?.querySelector<HTMLButtonElement>(`[data-sat="${restoreFocus.value}"]`);
    if (leaf) {
      leaf.focus({ preventScroll: true });
      restoreFocus.value = null;
    }
  });
  onMounted(() => {
    const onEscape = (event: KeyboardEvent) => {
      const target = event.target;
      if (!detail.value || event.key !== 'Escape' || event.defaultPrevented || !region.value) return;
      if (target instanceof Node && (region.value.contains(target) ||
          target === region.value.parentElement || target === document.body || target === document)) {
        event.preventDefault();
        event.stopPropagation();
        closeDetail();
      }
    };
    document.addEventListener('keydown', onEscape);
    cleanups.push(() => document.removeEventListener('keydown', onEscape));
  });
  return () => {
    const {groups, group, onGroup, onSelect, onBack, animated} = props;
    const {locale, t} = language;
    const subset = group.records.slice(page.value * pageSize.value, (page.value + 1) * pageSize.value);
    const coreX = compact.value ? 13 : 10;
    const groupLeft = 23;
    const groupWidth = Math.min(170, size.value.width * .18);
    const rootX = compact.value ? 27 : groupLeft + groupWidth / size.value.width * 100;
    const pitch = Math.min(62, (size.value.height - 8) / groups.length);
    const groupRows = groups.map((band, i) => ({
      band, y: 50 + (i - (groups.length - 1) / 2) * pitch / size.value.height * 100,
    }));
    const rootY = compact.value ? 50 : groupRows.find(row => row.band.id === group.id)!.y;
    const leaves = subset.map((record, index) => {
      const y = (index + .5) / subset.length * 100;
      const bend = Math.cos((y - 50) / 100 * Math.PI);
      const x = (compact.value ? 47 : 62) + bend * (compact.value ? 6 : 8);
      const path = `M${rootX} ${rootY} C${rootX + (x - rootX) * .48} ${rootY}, ${x - (x - rootX) * .38} ${y}, ${x} ${y}`;
      const ordinal = page.value * pageSize.value + index;
      const tone = groups[ordinal % groups.length].color;
      const timing = {
        '--branch-delay': `${(intro.value ? 1080 : 55) + index * 145}ms`,
        '--trace-start': `${rootX}%`, '--trace-end': `${x}%`,
        '--leaf-tone': `color-mix(in oklab, ${tone} 72%, var(--atlas-halo))`,
        '--wash-angle': `${100 + ordinal % 40}deg`,
      } as CSSProperties;
      return { record, x, y, path, timing };
    });
    const selectedPath = leaves.find(({record}) => record.noradId === detail.value?.noradId);
    return (
      <section ref={region} class="ob-view" data-animated={animated} data-intro={intro.value} data-detail={Boolean(detail.value)}
        style={{ '--orbit-accent': 'color-mix(in oklab,#af94dd 62%,var(--atlas-halo))' } as CSSProperties}
        aria-label={t(`轨道倾角 ${group.label} 卫星分支`, `Satellite branches at ${group.label} inclination`)}>
        <div class="ob-layout">
          <div class="ob-browser">
            <button type="button" class="orbit-nav-button ob-back" onClick={onBack}><ArrowLeft size={15} /> {t('全部轨道组', 'All orbit groups')}</button>
            <div class="ob-diagram" ref={graph} data-compact={compact.value}>
              <nav ref={directory} class="ob-groups" aria-label={t('按倾角切换轨道组','Switch inclination group')}>
                {groupRows.map(({band,y}, i) => <button type="button" class="ob-group" key={band.id}
                  aria-pressed={band.id === group.id} onClick={() => {if (band.id !== group.id) onGroup(band.id);}}
                  style={{left:`${groupLeft}%`,top:`${y}%`,'--group-width':`${groupWidth}px`,'--group-tone':band.color,'--group-delay':`${370+i*85}ms`} as CSSProperties}>
                  <i aria-hidden="true"/><span><strong>{band.label}</strong><small>{band.count.toLocaleString(localeTag(locale))} {t('颗卫星','satellites')}</small></span>
                </button>)}
              </nav>
              <div class="ob-plot">
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" class="ob-traces" aria-hidden="true">
                <defs>{leaves.map(({record,timing,x,y}) => <linearGradient key={record.noradId} id={gradientId + record.noradId} style={timing}
                  gradientUnits="userSpaceOnUse" x1={rootX} x2={x} y1={rootY} y2={y}>
                  <stop stop-color="var(--ob-gold)"/><stop offset=".55" stop-color="var(--atlas-halo)"/><stop offset="1" stop-color="var(--leaf-tone)"/>
                </linearGradient>)}</defs>
                <g class="ob-stems" style={{ '--trace-start': `${coreX}%`, '--trace-end': `${compact.value ? rootX : groupLeft}%` } as CSSProperties}>
                  {compact.value ? <path class="ob-stem" d={`M${coreX} 50H${rootX}`}/> : groupRows.map(({band,y},i) =>
                    <path key={band.id} class="ob-stem" data-current={band.id===group.id} style={{'--group-delay':`${250+i*85}ms`, '--group-tone':band.color} as CSSProperties}
                      d={`M${coreX} 50 C17 50,17 ${y},${groupLeft} ${y}`}/>)}
                </g>
                {leaves.map(({ record, path, timing }) => (
                  <g key={record.noradId} style={timing}><path class="ob-branch-line"
                    vector-effect="non-scaling-stroke" stroke={`url(#${gradientId}${record.noradId})`}
                    data-on={record.noradId === (hovered.value ?? detail.value?.noradId)}
                    d={path} /><path class="ob-glint" vector-effect="non-scaling-stroke" d={path}/></g>
                ))}
                {selectedPath && <path key={`pulse-${selectedPath.record.noradId}`} class="ob-pulse"
                  style={selectedPath.timing} vector-effect="non-scaling-stroke" d={selectedPath.path} />}
              </svg>
              <div class="ob-orb" style={{left:`${coreX}%`}} aria-hidden="true"><i /></div>
              <div class="ob-root-label" style={{left:`${coreX}%`}}><strong>Starlink</strong><span>{compact.value ? group.label : t('在轨星座','Constellation')}</span></div>
              <div class="ob-connector" style={{ left: `${rootX}%`,top:`${rootY}%` }} aria-hidden="true" />
              {leaves.map(({ record, x, y, timing }) => (
                <button type="button" class="ob-leaf" key={record.noradId} data-sat={record.noradId}
                  aria-pressed={detail.value?.noradId === record.noradId} aria-label={t(`查看 ${record.name} 详情`, `View details for ${record.name}`)}
                  style={{ ...timing, top: `${y}%`, left: `${x}%`, maxWidth: `calc(${100 - x}% - 3px)` }}
                  onFocus={() => hovered.value = record.noradId} onBlur={() => hovered.value = null}
                  onPointerenter={() => hovered.value = record.noradId} onPointerleave={() => hovered.value = null}
                  onClick={() => { dismissed.value = null; onSelect(record); }}>
                  <i aria-hidden="true" /><span><strong>{record.name}</strong><small>NORAD {record.noradId}</small></span>
                </button>
              ))}
              </div>
            </div>
            <div class="ob-pager">
              <button type="button" class="orbit-nav-button ob-icon" aria-label={t('上一页卫星', 'Previous page of satellites')} disabled={page.value === 0} onClick={() => changePage(page.value - 1)}><ChevronLeft size={16} /></button>
              <span aria-live="polite">{t(`第 ${page.value + 1} / ${pages.value} 页`, `Page ${page.value + 1} of ${pages.value}`)}</span>
              <button type="button" class="orbit-nav-button ob-icon" aria-label={t('下一页卫星', 'Next page of satellites')} disabled={page.value + 1 >= pages.value} onClick={() => changePage(page.value + 1)}><ChevronRight size={16} /></button>
            </div>
          </div>
          {detail.value && <OrbitDetail key={detail.value.noradId} record={detail.value} onClose={closeDetail} />}
        </div>
      </section>
    );
  };
}, {name: 'GroupBranches', props: ['groups', 'group', 'onGroup', 'selectedRecord', 'onSelect', 'onBack', 'animated', 'opening']});
export const OrbitBranches = defineComponent((props: Props) => {
  const opening = ref(true);
  let focusGroup = false;
  const host = ref<HTMLDivElement | null>(null);
  watch(() => props.group.id, () => {
    if (focusGroup) host.value?.querySelector<HTMLButtonElement>('.ob-group[aria-pressed="true"]')?.focus({preventScroll:true});
    focusGroup = false;
  }, {flush: 'post'});
  return () => {
    return <div class="ob-host" ref={host}><GroupBranches key={props.group.id} {...props} opening={opening.value}
      onGroup={id => {
        focusGroup = document.activeElement?.matches('.ob-group:focus-visible') ?? false;
        opening.value = false;
        props.onGroup(id);
      }}/></div>;
  };
}, {name: 'OrbitBranches', props: ['groups', 'group', 'onGroup', 'selectedRecord', 'onSelect', 'onBack', 'animated']});
