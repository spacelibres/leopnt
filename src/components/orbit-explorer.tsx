'use client';

import Link from 'next/link';
import {useEffect, useMemo, useRef, useState, type CSSProperties} from 'react';
import {
  ArrowDownRight, ArrowUpRight, ChevronDown, CircleHelp,
  Database, Focus, Minus, Orbit, Pause, Play,
  Plus, Radio, Search, Tags,
} from 'lucide-react';
import {useCatalog} from './catalog-provider';
import {ToolbarMenu} from './toolbar-menu';
import {OrbitNetwork} from './orbit-network';
import {OrbitBranches} from './orbit-branches';
import {ATLAS_OVERVIEW_EVENT, buildOrbitGroups} from '@/lib/orbit-explorer';
import type {OrbitRecord} from '@/lib/starlink';
import {localeTag, useLanguage} from '@/lib/i18n';
import {APP_VERSION, RELEASE_URL} from '@/lib/version';
import './orbit-explorer.css';


export function OrbitExplorer() {
  const {locale, t} = useLanguage();
  const {catalog, loading, error} = useCatalog();
  const groups = useMemo(() => catalog ? buildOrbitGroups(catalog.records) : [], [catalog]);
  const [activeId, setActiveId] = useState<string|null>(null);
  const [inBranch, setInBranch] = useState(false);
  const [record, setRecord] = useState<OrbitRecord|null>(null);
  const [zoom, setZoom] = useState(1);
  const [labels, setLabels] = useState(true);
  const [animated, setAnimated] = useState(true);
  const [tour, setTour] = useState(false);
  const [replay, setReplay] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const returnFocus = useRef<HTMLElement|SVGElement|null>(null);
  const branchRegion = useRef<HTMLDivElement>(null);
  const demoButton = useRef<HTMLButtonElement>(null);
  const selected = groups.find(group => group.id === activeId);
  const tourGroup = useMemo(() => groups.reduce<typeof selected>((largest, group) =>
    !largest || group.count > largest.count ? group : largest, undefined), [groups]);
  const date = useMemo(() => {
    if (!catalog) return '—';
    return new Intl.DateTimeFormat(localeTag(locale), {
      year:'numeric', month:locale === 'en' ? 'short' : '2-digit', day:'2-digit', timeZone:'Asia/Shanghai',
    }).format(new Date(catalog.fetchedAt)).replaceAll('/', '.');
  }, [catalog, locale]);
  const demoLabel = tour ? t('停止演示', 'Stop tour') : t('播放演示', 'Play tour');
  const sourceLabel = t('星历数据', 'Orbit data');
  const searchLabel = t('搜索卫星名称或 NORAD 编号', 'Search by name or NORAD ID');
  const labelToggle = t('显示节点标签', 'Show node labels');
  const resetZoom = t('还原比例', 'Reset zoom');
  const motionLabel = animated ? t('暂停星图动效', 'Pause map animation') : t('播放星图动效', 'Play map animation');
  const term = query.trim().toLowerCase();
  const hits = useMemo(() => {
    if (!term) return [];
    const buckets: {record:OrbitRecord; groupId:string}[][] = [[], [], []];
    for (const group of groups) {
      for (const item of group.records) {
        const name = item.name.toLowerCase();
        const norad = String(item.noradId);
        if (!name.includes(term) && !norad.includes(term)) continue;
        const suffix = name.replace(/^starlink[-\s]+/, '');
        const rank = [name, norad, suffix].includes(term) ? 0 :
          [name, norad, suffix].some(value => value.startsWith(term)) ? 1 : 2;
        if (buckets[rank].length < 6) buckets[rank].push({record:item, groupId:group.id});
      }
    }
    return buckets.flat().slice(0, 6);
  }, [term, groups]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduceMotion(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!activeId || inBranch) return;
    const timer = window.setTimeout(() => setInBranch(true), animated && !reduceMotion ? 455 : 0);
    return () => window.clearTimeout(timer);
  }, [activeId, inBranch, animated, reduceMotion]);

  useEffect(() => {
    if (inBranch && !tour) branchRegion.current?.focus({preventScroll:true});
  }, [inBranch, tour]);

  useEffect(() => {
    if (!tour || !tourGroup) return;
    const stopOnInput = (event:Event) => {
      if (event.target instanceof Element && event.target.closest('.workspace-language')) return;
      if ((event instanceof KeyboardEvent && event.key === 'Escape') ||
          !(event.target instanceof Element && event.target.closest('.atlas-demo'))) setTour(false);
    };
    document.addEventListener('pointerdown', stopOnInput, true);
    document.addEventListener('keydown', stopOnInput, true);
    const enter = window.setTimeout(() => setActiveId(tourGroup.id), 3850);
    const inspect = window.setTimeout(() => setRecord(tourGroup.records[0]), 8300);
    const finish = window.setTimeout(() => {
      setInBranch(false);
      setActiveId(null);
      setRecord(null);
      setTour(false);
      demoButton.current?.focus({preventScroll:true});
    }, 13200);
    return () => {
      [enter, inspect, finish].forEach(window.clearTimeout);
      document.removeEventListener('pointerdown', stopOnInput, true);
      document.removeEventListener('keydown', stopOnInput, true);
    };
  }, [tour, tourGroup]);

  function playTour() {
    if (tour) {setTour(false);return;}
    setInBranch(false);
    setActiveId(null);
    setRecord(null);
    setZoom(1);
    setLabels(true);
    setSearchOpen(false);
    setAnimated(true);
    setReplay(sequence => sequence + 1);
    returnFocus.current = demoButton.current;
    setTour(true);
  }

  function openGroup(id:string, target:OrbitRecord|null = null) {
    if (!inBranch && !activeId) returnFocus.current = document.activeElement as HTMLElement|SVGElement;
    setSearchOpen(false);
    setQuery('');
    setRecord(target);
    setActiveId(id);
  }

  function overview() {
    setInBranch(false);
    setActiveId(null);
    setRecord(null);
    setZoom(1);
    requestAnimationFrame(() => {
      const trigger = returnFocus.current;
      if (trigger?.isConnected) trigger.focus({preventScroll:true});
      else document.querySelector<SVGElement>('.on-portal')?.focus({preventScroll:true});
    });
  }

  useEffect(() => {
    const reset = () => {
      setTour(false);
      setQuery('');
      setSearchOpen(false);
      overview();
    };
    window.addEventListener(ATLAS_OVERVIEW_EVENT, reset);
    return () => window.removeEventListener(ATLAS_OVERVIEW_EVENT, reset);
  }, []);

  useEffect(() => {
    const onKey = (event:KeyboardEvent) => {
      if (event.defaultPrevented || (event.target instanceof Element &&
        event.target.closest('.workspace-header,dialog,[role="dialog"]'))) return;
      if (event.key === 'Escape') {
        if (searchOpen) {
          setSearchOpen(false);
          input.current?.focus();
        } else if (activeId) overview();
      }
      if (event.key === '/' && !inBranch && event.target !== input.current && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen, activeId, inBranch]);

  function resize(value:number) {
    setZoom(Math.max(0.65, Math.min(2, Number(value.toFixed(2)))));
  }

  return <div className="atlas-page">
    <div className="atlas-frame">
      <section className={'atlas-stage' + (inBranch ? ' atlas-stage--branch' : '')}
        aria-label={t('交互星座图谱', 'Interactive constellation atlas')}
        data-group={selected?.id} data-atmosphere-motion={animated && !reduceMotion}
        style={selected ? {'--atlas-group': selected.color} as CSSProperties : undefined}>
        <div className="atlas-atmosphere" aria-hidden="true"/>
        <div className="atlas-stage-head">
          <div className="atlas-heading">
            <h1>{inBranch && selected ? t('轨道分组详情', 'Inclination group') : t('星链轨道图谱', 'Starlink orbit atlas')}</h1>
            <p>{inBranch && selected
              ? `${selected.label} · ${t('卫星目录', 'Satellite catalog')}`
              : t('按轨道倾角探索 Starlink 星座', 'Satellites by orbital inclination')}</p>
          </div>
          <div className="atlas-actions">
            <button ref={demoButton} type="button" className="orbit-nav-button atlas-demo" aria-pressed={tour}
              aria-label={demoLabel} title={demoLabel} disabled={!tourGroup} onClick={playTour}>
              {tour ? <Pause/> : <Play/>}<span>{demoLabel}</span>
            </button>
            <ToolbarMenu className="atlas-source" label={sourceLabel} trigger={<>
              <Database/><span>{sourceLabel}<time>{date}</time></span><ChevronDown/>
            </>}>
              <section className="atlas-source-data">
                <h2>{t('星历目录', 'Orbit catalog')}</h2>
                {catalog ? <><dl>
                  <div><dt>{t('快照日期', 'Snapshot date')}</dt><dd>{date}</dd></div>
                  <div><dt>{t('卫星数量', 'Satellites')}</dt><dd>{catalog.count.toLocaleString(localeTag(locale))}</dd></div>
                  <div><dt>{t('原始来源', 'Source')}</dt><dd>{catalog.source}</dd></div>
                  <div><dt>{t('目录指纹', 'Catalog fingerprint')}</dt><dd>{catalog.id}</dd></div>
                </dl><p>{t('图中连线表示卫星的倾角分组。过境预测使用星历历元前后 72 小时内的数据。', 'Lines group satellites by orbital inclination. Pass predictions use data within 72 hours of the orbit epoch.')}</p></>
                  : <p>{loading ? t('正在读取目录…', 'Loading the catalog…') : error || t('没有可用的目录。', 'No catalog is available.')}</p>}
                <Link href="/docs" className="orbit-nav-button">{t('查看计算方法', 'View calculation methods')}<ArrowUpRight/></Link>
              </section>
            </ToolbarMenu>
          </div>
        </div>
        {selected && inBranch ? <div className="atlas-branches" ref={branchRegion} tabIndex={-1}>
          <OrbitBranches groups={groups} group={selected} onGroup={openGroup} selectedRecord={record} onSelect={setRecord} onBack={overview} animated={animated && !reduceMotion}/>
        </div> : <>
          <div className="atlas-network">
            {!!groups.length && <OrbitNetwork key={replay} replayOpening={tour} groups={groups} selectedId={activeId} onSelect={openGroup} onSelectRecord={openGroup} zoom={zoom} onZoom={resize} showLabels={labels} animated={animated && !reduceMotion}/>}
          </div>
          {!groups.length && <div className="atlas-message" role="status">
            <Orbit size={28}/><strong>{loading ? t('正在展开星历目录', 'Loading the orbit catalog') : t('暂无可用星图', 'No orbit map available')}</strong>
            {!loading && <><p>{error || t('本地目录中没有可展示的卫星。', 'The local catalog contains no satellites to display.')}</p><button onClick={() => window.location.reload()}>{t('重新读取', 'Reload catalog')}</button></>}
          </div>}
          {!!groups.length && <aside className="atlas-index" aria-label={t('按轨道倾角选择分组', 'Select an inclination group')}>
            <span>INCL.</span>
            <div className="atlas-scale">{groups.map(group => <button className="orbit-nav-button" key={group.id} title={group.label} aria-label={t('展开' + group.label, 'Explore group ' + group.label)} aria-pressed={group.id === activeId} onClick={() => openGroup(group.id)}>
              {group.label}
            </button>)}</div>
          </aside>}
          {!!groups.length && <div className="atlas-controls">
            <aside className="atlas-legend" aria-label={t('图谱图例', 'Map legend')}>
              <div><span className="atlas-key atlas-key--core"/>{t('星座核心', 'Constellation')}</div>
              <div><span className="atlas-key atlas-key--group"/>{t('倾角分组', 'Orbit group')}</div>
              <div><span className="atlas-key atlas-key--satellite"/>{t('卫星样本', 'Sample satellite')}</div>
            </aside>
            <div className="atlas-toolbar" role="group" aria-label={t('星图视图控制', 'Map controls')}>
              <button onClick={() => resize(zoom - 0.15)} disabled={zoom <= 0.65} title={t('缩小', 'Zoom out')} aria-label={t('缩小星图', 'Zoom out of the map')}><Minus/></button>
              <button className="atlas-scale-value" onClick={() => setZoom(1)} aria-label={resetZoom} title={resetZoom}>{Math.round(zoom * 100)}%</button>
              <button onClick={() => resize(zoom + 0.15)} disabled={zoom >= 2} title={t('放大', 'Zoom in')} aria-label={t('放大星图', 'Zoom in on the map')}><Plus/></button><i/>
              <button aria-label={labelToggle} aria-pressed={labels} title={labelToggle} onClick={() => setLabels(value => !value)}><Tags/></button>
              <button aria-label={motionLabel} aria-pressed={animated && !reduceMotion} title={reduceMotion ? t('已跟随系统减少动态效果', 'Reduced motion is enabled on your device') : motionLabel} disabled={reduceMotion} onClick={() => setAnimated(value => !value)}>{animated && !reduceMotion ? <Pause/> : <Play/>}</button>
            </div>
            <div className="atlas-dock" onBlur={event => {if (!event.currentTarget.contains(event.relatedTarget)) setSearchOpen(false);}}>
              <div className="atlas-readouts">
                <div><span>{t('目录卫星', 'Satellites')}</span><strong>{catalog ? catalog.count.toLocaleString(localeTag(locale)) : '—'}</strong></div>
                <div><span>{t('轨道分组', 'Groups')}</span><strong>{catalog ? String(groups.length).padStart(2,'0') : '—'}</strong></div>
                <div><span>{t('星历格式', 'Format')}</span><strong>{catalog?.format.split(/[ -]/)[0].toUpperCase() || '—'}</strong></div>
              </div>
              <div className="atlas-search-area">
                <form className="atlas-search" onSubmit={event => {event.preventDefault();if (hits.length) openGroup(hits[0].groupId, hits[0].record);else input.current?.focus();}}>
                  <Search size={15}/><input ref={input} aria-label={searchLabel} placeholder={searchLabel} value={query} onChange={event => {setQuery(event.target.value);setSearchOpen(true);}} onFocus={() => setSearchOpen(true)}/>
                  {term ? <button aria-label={t('打开首个匹配卫星', 'Open the first matching satellite')} disabled={!hits.length}><ArrowUpRight size={14}/></button> : <kbd>/</kbd>}
                </form>
                {searchOpen && term && <div className="atlas-hits" aria-label={t('搜索结果', 'Search results')}>
                  {hits.length ? hits.map(hit => <button key={hit.record.noradId} onClick={() => openGroup(hit.groupId, hit.record)}><Radio size={13}/><strong>{hit.record.name}</strong><span>{hit.record.noradId}</span><ArrowUpRight size={13}/></button>) : <p role="status">{t('没有匹配的卫星，试试名称或 NORAD 编号。', 'No satellites match. Try a name or NORAD ID.')}</p>}
                </div>}
              </div>
            </div>
          </div>}
        </>}
      </section>
      <footer className="atlas-footer"><span><i className={catalog ? 'is-loaded' : ''}/>{catalog ? t('本地星历已载入', 'Local catalog loaded') : loading ? t('读取本地星历', 'Loading local catalog') : t('本地星历不可用', 'Local catalog unavailable')}</span>
        <span className="atlas-hint">{inBranch ? <ArrowDownRight/> : <Focus/>}{inBranch ? t('选择卫星查看轨道参数', 'Select a satellite to see its orbital elements') : t('选择节点展开轨道分组', 'Select a node to explore its orbit group')}</span>
        <a className="atlas-version" href={RELEASE_URL} target="_blank" rel="noreferrer" title={t(`当前版本 v${APP_VERSION}`, `Current version v${APP_VERSION}`)}>v{APP_VERSION}</a>
        <Link className="orbit-nav-button" href="/guide"><CircleHelp/>{t('认识低轨导航', 'LEO navigation guide')}<ArrowUpRight/></Link>
      </footer>
    </div>
  </div>;
}
