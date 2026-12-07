'use client';

import Link from 'next/link';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowUpRight, ChevronLeft, ChevronRight, Home, LayoutGrid, Maximize2,
  Minimize2, Presentation, X,
} from 'lucide-react';
import {pitchSlides, type PitchAct, type PitchCard, type PitchMetric, type PitchSlide, type PitchStep} from '@/lib/pitch-content';
import {languages, locales, useLanguage, type Locale} from '@/lib/i18n';
import {APP_VERSION, RELEASE_URL} from '@/lib/version';
import {themeAsset, useTheme} from './theme-provider';
import {PitchScene} from './pitch-scene';
import './pitch-deck.css';

const acts: {id: PitchAct; index: string; zh: string; en: string}[] = [
  {id: 'context', index: '01', zh: '全球格局', en: 'Global context'},
  {id: 'technology', index: '02', zh: '技术真相', en: 'Technology reality'},
  {id: 'market', index: '03', zh: '市场窗口', en: 'Market window'},
  {id: 'future', index: '04', zh: '未来路线', en: 'Future roadmap'},
];

const actInfo = (id: PitchAct) => acts.find((item) => item.id === id) ?? acts[0];
const actStart = (id: PitchAct) => pitchSlides.findIndex((item) => item.act === id);

function Metrics({items}: {items: PitchMetric[]}) {
  return <div className="pitch-metrics">
    {items.map((item) => <div key={item.label}>
      <strong>{item.value}</strong>
      <span>{item.label}</span>
      {item.note && <small>{item.note}</small>}
    </div>)}
  </div>;
}

function Cards({items}: {items: PitchCard[]}) {
  return <div className="pitch-cards">
    {items.map((item) => {
      const Icon = item.icon;
      return <article key={item.title} className="pitch-card">
        {item.tag && <span className="pitch-card-tag">{item.tag}</span>}
        <h3>{Icon && <Icon aria-hidden="true" />}{item.title}</h3>
        <p>{item.text}</p>
      </article>;
    })}
  </div>;
}

function Steps({items}: {items: PitchStep[]}) {
  return <div className="pitch-steps">
    {items.map((item) => <article key={item.label} className="pitch-step">
      <span>{item.label}</span>
      <h3>{item.title}</h3>
      <p>{item.text}</p>
    </article>)}
  </div>;
}

function Bars({slide}: {slide: PitchSlide}) {
  return <div className="pitch-market">
    <div className="pitch-bars">
      {slide.bars?.map((bar) => <div key={bar.label} className="pitch-bar-row">
        <div className="pitch-bar-label"><span>{bar.label}</span><small>{bar.note}</small></div>
        <div className="pitch-bar-track"><i style={{width: `${bar.value}%`}} /></div>
      </div>)}
    </div>
    {slide.cards && <Cards items={slide.cards} />}
  </div>;
}

function localizeSlide(slide: PitchSlide, tr: (value: string) => string): PitchSlide {
  return {
    ...slide,
    kicker: tr(slide.kicker),
    title: tr(slide.title),
    subtitle: slide.subtitle ? tr(slide.subtitle) : undefined,
    note: slide.note ? tr(slide.note) : undefined,
    metrics: slide.metrics?.map(item => ({...item, value: tr(item.value), label: tr(item.label), note: item.note ? tr(item.note) : undefined})),
    cards: slide.cards?.map(item => ({...item, tag: item.tag ? tr(item.tag) : undefined, title: tr(item.title), text: tr(item.text)})),
    steps: slide.steps?.map(item => ({...item, label: tr(item.label), title: tr(item.title), text: tr(item.text)})),
    bars: slide.bars?.map(item => ({...item, label: tr(item.label), note: tr(item.note)})),
    actions: slide.actions?.map(item => ({...item, label: tr(item.label)})),
    bullets: slide.bullets?.map(item => tr(item)),
  };
}

function SlideBody({slide}: {slide: PitchSlide}) {
  if (slide.layout === 'cover' || slide.layout === 'closing' || slide.layout === 'statement') {
    return <>
      <div className="pitch-slide-copy">
        <h1 className="pitch-title">{slide.title}</h1>
        {slide.subtitle && <p className="pitch-subtitle">{slide.subtitle}</p>}
      </div>
      {slide.metrics && <Metrics items={slide.metrics} />}
      {slide.actions && <nav className="pitch-actions" aria-label="路演行动">
        {slide.actions.map((action) => <Link key={action.href} href={action.href} prefetch={false}>
          {action.label}<ArrowUpRight aria-hidden="true" />
        </Link>)}
      </nav>}
    </>;
  }
  if (slide.layout === 'flow' && slide.steps) {
    return <>
      <div className="pitch-slide-copy"><h1 className="pitch-title">{slide.title}</h1>{slide.subtitle && <p className="pitch-subtitle">{slide.subtitle}</p>}</div>
      <Steps items={slide.steps} />
    </>;
  }
  if (slide.layout === 'timeline' && slide.steps) {
    return <>
      <div className="pitch-slide-copy"><h1 className="pitch-title">{slide.title}</h1>{slide.subtitle && <p className="pitch-subtitle">{slide.subtitle}</p>}</div>
      <div className="pitch-timeline">{slide.steps.map((step) => <article key={step.label}>
        <span>{step.label}</span><h3>{step.title}</h3><p>{step.text}</p>
      </article>)}</div>
    </>;
  }
  if (slide.layout === 'market') {
    return <>
      <div className="pitch-slide-copy"><h1 className="pitch-title">{slide.title}</h1>{slide.subtitle && <p className="pitch-subtitle">{slide.subtitle}</p>}</div>
      <Bars slide={slide} />
    </>;
  }
  return <>
    <div className="pitch-slide-copy"><h1 className="pitch-title">{slide.title}</h1>{slide.subtitle && <p className="pitch-subtitle">{slide.subtitle}</p>}</div>
    {slide.metrics && <Metrics items={slide.metrics} />}
    {slide.cards && <Cards items={slide.cards} />}
  </>;
}

export function PitchDeck() {
  const {t, tr, locale, setLocale} = useLanguage();
  const {palette} = useTheme();
  const [index, setIndex] = useState(0);
  const [overview, setOverview] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const touch = useRef<{x: number; y: number} | null>(null);
  const fromHash = useRef(false);
  const currentIndex = useRef(index);
  currentIndex.current = index;
  const slide = pitchSlides[index];
  const activeAct = actInfo(slide.act);
  const localizedSlide = useMemo(() => localizeSlide(slide, tr), [slide, tr]);
  const total = pitchSlides.length;
  const go = useCallback((next: number) => {
    setIndex(Math.max(0, Math.min(total - 1, next)));
  }, [total]);

  useEffect(() => {
    const syncHash = () => {
      const value = Number(window.location.hash.replace(/^#/, ''));
      if (Number.isInteger(value) && value >= 1 && value <= total && value - 1 !== currentIndex.current) {
        fromHash.current = true;
        setIndex(value - 1);
      }
    };
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, [total]);

  useEffect(() => {
    if (fromHash.current) fromHash.current = false;
    else window.history.replaceState(null, '', `#${index + 1}`);
    document.title = `${tr(pitchSlides[index].title).replace(/\n/g, ' ')} | LEOPNT 路演`;
  }, [index, tr]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (event.key === ' ' && target instanceof HTMLElement && target.closest('button, a')) return;
      if (event.key === 'Escape' && overview) {
        event.preventDefault();
        setOverview(false);
        return;
      }
      if (event.key === 'Escape' && document.fullscreenElement) {
        void document.exitFullscreen();
        return;
      }
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown' || event.key === 'PageDown' || event.key === ' ') {
        event.preventDefault();
        go(index + 1);
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp' || event.key === 'PageUp') {
        event.preventDefault();
        go(index - 1);
      } else if (event.key === 'Home') {
        event.preventDefault();
        go(0);
      } else if (event.key === 'End') {
        event.preventDefault();
        go(total - 1);
      } else if (event.key.toLowerCase() === 'f') {
        event.preventDefault();
        void toggleFullscreen();
      } else if (event.key.toLowerCase() === 'o') {
        event.preventDefault();
        setOverview((value) => !value);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, index, overview, total]);

  useEffect(() => {
    const sync = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  async function toggleFullscreen() {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen?.();
  }

  return <div className="pitch-page" data-slide={index + 1} data-act={slide.act}>
    <PitchScene mode={localizedSlide.visual} act={slide.act} />
    <div className="pitch-wash" aria-hidden="true" />
    <nav className="pitch-acts" aria-label={t('章节', 'Chapters')}>
      {acts.map((item) => {
        const active = item.id === slide.act;
        return <button type="button" key={item.id} className={active ? 'is-active' : undefined}
          aria-current={active ? 'step' : undefined}
          data-label={`${item.index} ${t(item.zh, item.en)}`}
          onClick={() => go(actStart(item.id))}>
          <span>{item.index}</span>
        </button>;
      })}
    </nav>
    <header className="pitch-topbar">
      <Link className="pitch-brand" href="/" prefetch={false} aria-label={t('返回 LEOPNT 首页', 'Back to LEOPNT home')}>
        <img src={themeAsset(palette.name, 'icon-on-dark')} width={34} height={34} alt="" />
        <span>LEO<b>PNT</b><small>{t('路演 · 2026', 'ROADSHOW · 2026')}</small></span>
      </Link>
      <div className="pitch-top-actions">
        <span className="pitch-deck-label">{t('演示文稿', 'DECK')} · {String(index + 1).padStart(2, '0')} / {total}</span>
        <span className="pitch-act-label">{activeAct.index} · {t(activeAct.zh, activeAct.en)}</span>
        <label className="sr-only" htmlFor="pitch-language">{t('选择语言', 'Choose a language')}</label>
        <select id="pitch-language" className="pitch-language" value={locale} onChange={event => setLocale(event.target.value as Locale)} aria-label={t('选择语言', 'Choose a language')}>
          {locales.map(item => <option key={item} value={item}>{languages[item].nativeName}</option>)}
        </select>
        <button type="button" onClick={() => setOverview(true)} aria-label={t('打开目录', 'Open slide overview')}><LayoutGrid />{t('目录', 'Overview')}</button>
        <button type="button" onClick={() => void toggleFullscreen()} aria-label={fullscreen ? t('退出全屏', 'Exit fullscreen') : t('全屏', 'Fullscreen')}>
          {fullscreen ? <Minimize2 /> : <Maximize2 />}{fullscreen ? t('退出', 'Exit') : t('全屏', 'Fullscreen')}
        </button>
        <Link href="/" prefetch={false} aria-label={t('返回网站', 'Back to website')}><Home />{t('返回网站', 'Website')}</Link>
      </div>
    </header>

    <main className="pitch-viewport" onTouchStart={(event) => {
      const point = event.touches[0];
      touch.current = {x: point.clientX, y: point.clientY};
    }} onTouchEnd={(event) => {
      const start = touch.current;
      if (!start) return;
      const point = event.changedTouches[0];
      const dx = point.clientX - start.x;
      const dy = point.clientY - start.y;
      touch.current = null;
      if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy)) return;
      go(index + (dx < 0 ? 1 : -1));
    }}>
      <section key={localizedSlide.id} className={'pitch-slide pitch-slide-' + localizedSlide.layout} data-visual={localizedSlide.visual}
        aria-roledescription="slide" aria-label={`${index + 1} / ${total} · ${localizedSlide.title.replace(/\n/g, ' ')}`}>
        <div className="pitch-kicker"><Presentation aria-hidden="true" />{localizedSlide.kicker}</div>
        <SlideBody slide={localizedSlide} />
        {localizedSlide.note && <p className="pitch-note">{localizedSlide.note}</p>}
      </section>
    </main>

    <footer className="pitch-controls">
      <div className="pitch-progress" aria-hidden="true">
        <i style={{width: `${((index + 1) / total) * 100}%`}} />
        {acts.map((item) => <span key={item.id} className="pitch-progress-tick" style={{left: `${(actStart(item.id) / total) * 100}%`}} />)}
      </div>
      <div className="pitch-control-row">
        <button type="button" onClick={() => go(index - 1)} disabled={index === 0} aria-label={t('上一页', 'Previous slide')}><ChevronLeft /></button>
        <span className="pitch-counter"><b>{String(index + 1).padStart(2, '0')}</b> / {String(total).padStart(2, '0')}</span>
        <span className="pitch-act-name">{activeAct.index} · {t(activeAct.zh, activeAct.en)}</span>
        <button type="button" onClick={() => go(index + 1)} disabled={index === total - 1} aria-label={t('下一页', 'Next slide')}><ChevronRight /></button>
        <span className="pitch-hint">{t('← → 翻页 · F 全屏 · O 目录', '← → navigate · F fullscreen · O overview')}</span>
        <button type="button" className="pitch-overview-button" onClick={() => setOverview(true)}><LayoutGrid />{t('全部页面', 'All slides')}</button>
        <a className="pitch-version" href={RELEASE_URL} target="_blank" rel="noreferrer" title={t(`当前版本 v${APP_VERSION}`, `Current version v${APP_VERSION}`)}>v{APP_VERSION}</a>
      </div>
    </footer>

    {overview && <div className="pitch-overview" role="dialog" aria-modal="true" aria-label={t('路演目录', 'Slide overview')}>
      <div className="pitch-overview-panel">
        <header><div><span>LEO-PNT · ROADSHOW 2026</span><h2>{t('路演目录', 'Slide overview')}</h2></div>
          <button type="button" onClick={() => setOverview(false)} aria-label={t('关闭目录', 'Close overview')}><X /></button></header>
        <nav className="pitch-overview-grid" aria-label={t('选择页面', 'Choose a slide')}>
          {pitchSlides.map((item, itemIndex) => <button type="button" key={item.id} data-act={item.act} aria-current={itemIndex === index ? 'page' : undefined}
            onClick={() => {setIndex(itemIndex); setOverview(false);}}>
            <span>{String(itemIndex + 1).padStart(2, '0')}</span>
            <strong>{tr(item.title).replace(/\n/g, ' ')}</strong>
            <small>{actInfo(item.act).index} · {tr(item.kicker)}</small>
          </button>)}
        </nav>
      </div>
    </div>}
  </div>;
}
