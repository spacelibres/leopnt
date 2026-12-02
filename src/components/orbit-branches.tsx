'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft, ArrowUpRight, ChevronLeft, ChevronRight, X } from 'lucide-react';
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

function OrbitDetail({ record, onClose }: { record: OrbitRecord; onClose: () => void }) {
  const {t} = useLanguage();
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const viewport = closeButton.current?.closest('.ob-view');
    if (viewport && viewport.clientWidth < 640) {
      closeButton.current?.focus({ preventScroll: true });
    }
  }, []);

  const epoch = new Date(record.epoch);
  const period = 1440 / record.meanMotion;
  return (
    <aside className="ob-detail" aria-label={t(`${record.name} 卫星详情`, `${record.name} satellite details`)}>
      <div className="ob-detail-heading">
        <h3>{record.name}</h3>
        <button type="button" className="orbit-nav-button ob-close ob-icon" aria-label={t('收起卫星详情', 'Close satellite details')} onClick={onClose} ref={closeButton}><X size={16} /></button>
      </div>
      <p className="ob-catalog-id">NORAD {record.noradId}</p>
      <div className="ob-angle">
        <div><span>{t('轨道倾角', 'Orbital inclination')}</span><strong>{record.inclination.toFixed(3)}°</strong></div>
        <svg viewBox="0 0 74 74" aria-hidden="true">
          <circle className="ob-angle-ring" cx="37" cy="37" r="26" />
          <path className="ob-equator" d="M3 37h68" />
          <g transform={`rotate(${-record.inclination} 37 37)`}>
            <path className="ob-vector" d="M11 37h52" /><circle cx="63" cy="37" r="2.4" fill="currentColor" />
          </g>
        </svg>
      </div>
      <dl>
        <div><dt>{t('轨道周期', 'Orbital period')}</dt><dd>{Number.isFinite(period) && period > 0 ? `${period.toFixed(2)} ${t('分钟', 'min')}` : t('未知', 'Unknown')}</dd></div>
        <div><dt>{t('平均运动', 'Mean motion')}</dt><dd>{record.meanMotion.toFixed(4)} {t('圈/天', 'rev/day')}</dd></div>
        <div className="ob-wide"><dt>{t('星历历元（UTC）', 'Orbit epoch (UTC)')}</dt><dd><time dateTime={record.epoch}>{Number.isFinite(epoch.getTime()) ? epoch.toISOString().slice(0, 19).replace('T', ' ') : t('未知', 'Unknown')}</time></dd></div>
      </dl>
      <Link className="orbit-nav-button ob-console-link" href={`/console?sat=${record.noradId}`}>{t('在星座控制台查看', 'Open in 3D Orbits')} <ArrowUpRight size={15} /></Link>
    </aside>
  );
}

function GroupBranches({ groups, group, onGroup, selectedRecord, onSelect, onBack, animated, opening }: Props & {opening:boolean}) {
  const {locale, t} = useLanguage();
  const gradientId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const region = useRef<HTMLElement>(null);
  const graph = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef<number | null>(null);
  const [size, setSize] = useState({ width: 700, height: 420 });
  const directory = useRef<HTMLElement>(null);
  const [intro, setIntro] = useState(opening && !selectedRecord);
  useLayoutEffect(() => {
    const element = graph.current;
    if (!element) return;
    if (element.clientWidth && element.clientHeight) setSize({width:element.clientWidth,height:element.clientHeight});
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      // In the compact detail view the diagram is temporarily hidden.
      if (width > 0 && height > 0) setSize({ width, height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const [offset, setOffset] = useState(() => selectedRecord ? Math.max(0, group.records.indexOf(selectedRecord)) : 0);
  const [dismissed, setDismissed] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const detail = selectedRecord && dismissed !== selectedRecord.noradId ? selectedRecord : null;
  const compact = size.width < 620 || size.height < 320;
  const plotHeight = size.height - (compact ? 66 : 0);
  const pageSize = Math.min(12, Math.max(2, Math.floor((plotHeight - 8) / 45)));
  const pages = Math.max(1, Math.ceil(group.count / pageSize));
  const page = Math.min(pages - 1, Math.floor(offset / pageSize));
  const subset = group.records.slice(page * pageSize, (page + 1) * pageSize);
  const coreX = compact ? 13 : 10;
  const groupLeft = 23;
  const groupWidth = Math.min(170, size.width * .18);
  const rootX = compact ? 27 : groupLeft + groupWidth / size.width * 100;
  const pitch = Math.min(62, (size.height - 8) / groups.length);
  const groupRows = groups.map((band, i) => ({
    band, y: 50 + (i - (groups.length - 1) / 2) * pitch / size.height * 100,
  }));
  const rootY = compact ? 50 : groupRows.find(row => row.band.id === group.id)!.y;
  useLayoutEffect(() => {
    const nav = directory.current;
    const active = nav?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (nav && active && compact) nav.scrollLeft = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
  }, [compact, group.id]);
  const leaves = subset.map((record, index) => {
    const y = (index + .5) / subset.length * 100;
    const bend = Math.cos((y - 50) / 100 * Math.PI);
    const x = (compact ? 47 : 62) + bend * (compact ? 6 : 8);
    const path = `M${rootX} ${rootY} C${rootX + (x - rootX) * .48} ${rootY}, ${x - (x - rootX) * .38} ${y}, ${x} ${y}`;
    const ordinal = page * pageSize + index;
    const tone = groups[ordinal % groups.length].color;
    const timing = {
      '--branch-delay': `${(intro ? 1080 : 55) + index * 145}ms`,
      '--trace-start': `${rootX}%`, '--trace-end': `${x}%`,
      '--leaf-tone': `color-mix(in oklab, ${tone} 72%, var(--atlas-halo))`,
      '--wash-angle': `${100 + ordinal % 40}deg`,
    } as CSSProperties;
    return { record, x, y, path, timing };
  });
  const selectedPath = leaves.find(({ record }) => record.noradId === detail?.noradId);

  function changePage(next: number) {
    setIntro(false);
    if (selectedRecord) setDismissed(selectedRecord.noradId);
    setHovered(null);
    setOffset(next * pageSize);
  }

  const closeDetail = useCallback(() => {
    if (!selectedRecord) return;
    restoreFocus.current = selectedRecord.noradId;
    setOffset(Math.max(0, group.records.indexOf(selectedRecord)));
    setDismissed(selectedRecord.noradId);
  }, [group.records, selectedRecord]);

  useLayoutEffect(() => {
    if (detail || restoreFocus.current === null) return;
    const leaf = graph.current?.querySelector<HTMLButtonElement>(`[data-sat="${restoreFocus.current}"]`);
    if (leaf) {
      leaf.focus({ preventScroll: true });
      restoreFocus.current = null;
    }
  }, [detail, page, pageSize]);

  useEffect(() => {
    if (!detail) return;
    const onEscape = (event: KeyboardEvent) => {
      const target = event.target;
      if (event.key !== 'Escape' || event.defaultPrevented || !region.current) return;
      if (target instanceof Node && (region.current.contains(target) ||
          target === region.current.parentElement || target === document.body || target === document)) {
        event.preventDefault();
        event.stopPropagation();
        closeDetail();
      }
    };
    document.addEventListener('keydown', onEscape);
    return () => document.removeEventListener('keydown', onEscape);
  }, [detail, closeDetail]);

  return (
    <section ref={region} className="ob-view" data-animated={animated} data-intro={intro} data-detail={Boolean(detail)}
      style={{ '--orbit-accent': 'color-mix(in oklab,#af94dd 62%,var(--atlas-halo))' } as CSSProperties}
      aria-label={t(`轨道倾角 ${group.label} 卫星分支`, `Satellite branches at ${group.label} inclination`)}>
      <div className="ob-layout">
        <div className="ob-browser">
          <button type="button" className="orbit-nav-button ob-back" onClick={onBack}><ArrowLeft size={15} /> {t('全部轨道组', 'All orbit groups')}</button>
          <div className="ob-diagram" ref={graph} data-compact={compact}>
            <nav ref={directory} className="ob-groups" aria-label={t('按倾角切换轨道组','Switch inclination group')}>
              {groupRows.map(({band,y}, i) => <button type="button" className="ob-group" key={band.id}
                aria-pressed={band.id === group.id} onClick={() => {if (band.id !== group.id) onGroup(band.id);}}
                style={{left:`${groupLeft}%`,top:`${y}%`,'--group-width':`${groupWidth}px`,'--group-tone':band.color,'--group-delay':`${370+i*85}ms`} as CSSProperties}>
                <i aria-hidden="true"/><span><strong>{band.label}</strong><small>{band.count.toLocaleString(localeTag(locale))} {t('颗卫星','satellites')}</small></span>
              </button>)}
            </nav>
            <div className="ob-plot">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="ob-traces" aria-hidden="true">
              <defs>{leaves.map(({record,timing,x,y}) => <linearGradient key={record.noradId} id={gradientId + record.noradId} style={timing}
                gradientUnits="userSpaceOnUse" x1={rootX} x2={x} y1={rootY} y2={y}>
                <stop stopColor="var(--ob-gold)"/><stop offset=".55" stopColor="var(--atlas-halo)"/><stop offset="1" stopColor="var(--leaf-tone)"/>
              </linearGradient>)}</defs>
              <g className="ob-stems" style={{ '--trace-start': `${coreX}%`, '--trace-end': `${compact ? rootX : groupLeft}%` } as CSSProperties}>
                {compact ? <path className="ob-stem" d={`M${coreX} 50H${rootX}`}/> : groupRows.map(({band,y},i) =>
                  <path key={band.id} className="ob-stem" data-current={band.id===group.id} style={{'--group-delay':`${250+i*85}ms`, '--group-tone':band.color} as CSSProperties}
                    d={`M${coreX} 50 C17 50,17 ${y},${groupLeft} ${y}`}/>)}
              </g>
              {leaves.map(({ record, path, timing }) => (
                <g key={record.noradId} style={timing}><path className="ob-branch-line"
                  vectorEffect="non-scaling-stroke" stroke={`url(#${gradientId}${record.noradId})`}
                  data-on={record.noradId === (hovered ?? detail?.noradId)}
                  d={path} /><path className="ob-glint" vectorEffect="non-scaling-stroke" d={path}/></g>
              ))}
              {selectedPath && <path key={`pulse-${selectedPath.record.noradId}`} className="ob-pulse"
                style={selectedPath.timing} vectorEffect="non-scaling-stroke" d={selectedPath.path} />}
            </svg>
            <div className="ob-orb" style={{left:`${coreX}%`}} aria-hidden="true"><i /></div>
            <div className="ob-root-label" style={{left:`${coreX}%`}}><strong>Starlink</strong><span>{compact ? group.label : t('在轨星座','Constellation')}</span></div>
            <div className="ob-connector" style={{ left: `${rootX}%`,top:`${rootY}%` }} aria-hidden="true" />
            {leaves.map(({ record, x, y, timing }) => (
              <button type="button" className="ob-leaf" key={record.noradId} data-sat={record.noradId}
                aria-pressed={detail?.noradId === record.noradId} aria-label={t(`查看 ${record.name} 详情`, `View details for ${record.name}`)}
                style={{ ...timing, top: `${y}%`, left: `${x}%`, maxWidth: `calc(${100 - x}% - 3px)` }}
                onFocus={() => setHovered(record.noradId)} onBlur={() => setHovered(null)}
                onPointerEnter={() => setHovered(record.noradId)} onPointerLeave={() => setHovered(null)}
                onClick={() => { setDismissed(null); onSelect(record); }}>
                <i aria-hidden="true" /><span><strong>{record.name}</strong><small>NORAD {record.noradId}</small></span>
              </button>
            ))}
            </div>
          </div>
          <div className="ob-pager">
            <button type="button" className="orbit-nav-button ob-icon" aria-label={t('上一页卫星', 'Previous page of satellites')} disabled={page === 0} onClick={() => changePage(page - 1)}><ChevronLeft size={16} /></button>
            <span aria-live="polite">{t(`第 ${page + 1} / ${pages} 页`, `Page ${page + 1} of ${pages}`)}</span>
            <button type="button" className="orbit-nav-button ob-icon" aria-label={t('下一页卫星', 'Next page of satellites')} disabled={page + 1 >= pages} onClick={() => changePage(page + 1)}><ChevronRight size={16} /></button>
          </div>
        </div>
        {detail && <OrbitDetail key={detail.noradId} record={detail} onClose={closeDetail} />}
      </div>
    </section>
  );
}

export function OrbitBranches(props: Props) {
  const [opening,setOpening] = useState(true);
  const focusGroup = useRef(false);
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (focusGroup.current) host.current?.querySelector<HTMLButtonElement>('.ob-group[aria-pressed="true"]')?.focus({preventScroll:true});
    focusGroup.current = false;
  }, [props.group.id]);
  return <div className="ob-host" ref={host}><GroupBranches key={props.group.id} {...props} opening={opening}
    onGroup={id => {
      focusGroup.current = document.activeElement?.matches('.ob-group:focus-visible') ?? false;
      setOpening(false);
      props.onGroup(id);
    }}/></div>;
}
