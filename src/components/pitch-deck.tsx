import {computed, defineComponent, nextTick, onMounted, onUnmounted, ref, watch, watchEffect} from 'vue';
import {RouterLink, useRoute, useRouter} from 'vue-router';
import {
  ArrowUpRight, ChevronLeft, ChevronRight, Home, LayoutGrid, Maximize2,
  Minimize2, Presentation, X,
} from '@lucide/vue';
import {pitchSlides, type PitchAct, type PitchCard, type PitchMetric, type PitchSlide, type PitchStep} from '@/lib/pitch-content';
import {useLanguage} from '@/lib/i18n';
import {APP_VERSION, RELEASE_URL} from '@/lib/version';
import {themeAsset, useTheme} from './theme-provider';
import {PitchScene} from './pitch-scene';
import './pitch-deck.css';

const acts: {id: PitchAct; index: string; zh: string; en: string}[] = [
  {id: 'context', index: '01', zh: '机会与需求', en: 'Opportunity'},
  {id: 'technology', index: '02', zh: '开放产品', en: 'Open product'},
  {id: 'market', index: '03', zh: '客户与服务', en: 'Customers & services'},
  {id: 'future', index: '04', zh: '目标与资金', en: 'Milestones & funding'},
];

const actInfo = (id: PitchAct) => acts.find((item) => item.id === id) ?? acts[0];
const actStart = (id: PitchAct) => pitchSlides.findIndex((item) => item.act === id);

function Metrics({items}: {items: PitchMetric[]}) {
  return <div class="pitch-metrics">
    {items.map((item) => <div key={item.label}>
      <strong>{item.value}</strong>
      <span>{item.label}</span>
      {item.note && <small>{item.note}</small>}
    </div>)}
  </div>;
}

function Cards({items}: {items: PitchCard[]}) {
  return <div class="pitch-cards">
    {items.map((item) => {
      const Icon = item.icon;
      return <article key={item.title} class="pitch-card">
        {item.tag && <span class="pitch-card-tag">{item.tag}</span>}
        <h3>{Icon && <Icon aria-hidden="true" />}{item.title}</h3>
        <p>{item.text}</p>
      </article>;
    })}
  </div>;
}

function Steps({items}: {items: PitchStep[]}) {
  return <div class="pitch-steps">
    {items.map((item) => <article key={item.label} class="pitch-step">
      <span>{item.label}</span>
      <h3>{item.title}</h3>
      <p>{item.text}</p>
    </article>)}
  </div>;
}

function Bars({slide}: {slide: PitchSlide}) {
  return <div class="pitch-market">
    <div class="pitch-bars">
      {slide.bars?.map((bar) => <div key={bar.label} class="pitch-bar-row">
        <div class="pitch-bar-label"><span>{bar.label}</span><small>{bar.note}</small></div>
        <div class="pitch-bar-track"><i style={{width: `${bar.value}%`}} /></div>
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
      <div class="pitch-slide-copy">
        <h1 class="pitch-title">{slide.title}</h1>
        {slide.subtitle && <p class="pitch-subtitle">{slide.subtitle}</p>}
      </div>
      {slide.metrics && <Metrics items={slide.metrics} />}
      {slide.actions && <nav class="pitch-actions" aria-label="路演行动">
        {slide.actions.map((action) => action.href.startsWith('https://') ? <a key={action.href} href={action.href} target="_blank" rel="noopener noreferrer">{action.label}<ArrowUpRight aria-hidden="true"/></a> : <RouterLink key={action.href} to={action.href}>
          {action.label}<ArrowUpRight aria-hidden="true" />
        </RouterLink>)}
      </nav>}
    </>;
  }
  if (slide.layout === 'flow' && slide.steps) {
    return <>
      <div class="pitch-slide-copy"><h1 class="pitch-title">{slide.title}</h1>{slide.subtitle && <p class="pitch-subtitle">{slide.subtitle}</p>}</div>
      <Steps items={slide.steps} />
    </>;
  }
  if (slide.layout === 'timeline' && slide.steps) {
    return <>
      <div class="pitch-slide-copy"><h1 class="pitch-title">{slide.title}</h1>{slide.subtitle && <p class="pitch-subtitle">{slide.subtitle}</p>}</div>
      <div class="pitch-timeline">{slide.steps.map((step) => <article key={step.label}>
        <span>{step.label}</span><h3>{step.title}</h3><p>{step.text}</p>
      </article>)}</div>
    </>;
  }
  if (slide.layout === 'market') {
    return <>
      <div class="pitch-slide-copy"><h1 class="pitch-title">{slide.title}</h1>{slide.subtitle && <p class="pitch-subtitle">{slide.subtitle}</p>}</div>
      <Bars slide={slide} />
    </>;
  }
  return <>
    <div class="pitch-slide-copy"><h1 class="pitch-title">{slide.title}</h1>{slide.subtitle && <p class="pitch-subtitle">{slide.subtitle}</p>}</div>
    {slide.metrics && <Metrics items={slide.metrics} />}
    {slide.cards && <Cards items={slide.cards} />}
  </>;
}

function Slide({slide, page, total}: {slide: PitchSlide; page: number; total: number}) {
  return <section class={'pitch-slide pitch-slide-' + slide.layout} data-visual={slide.visual}
    aria-roledescription="slide" aria-label={`${page} / ${total} · ${slide.title.replace(/\n/g, ' ')}`}>
    <div class="pitch-kicker"><Presentation aria-hidden="true" />{slide.kicker}</div>
    <SlideBody slide={slide} />
    {slide.note && <p class="pitch-note">{slide.note}</p>}
  </section>;
}

export const PitchDeck = defineComponent(() => {
  const {t, tr} = useLanguage();
  const theme = useTheme();
  const router = useRouter();
  const route = useRoute();
  const index = ref(0);
  const overview = ref(false);
  const fullscreen = ref(false);
  const localizedSlides = computed(() => pitchSlides.map(slide => localizeSlide(slide, tr)));
  const fitArea = ref<HTMLElement | null>(null);
  const measurement = ref<HTMLElement | null>(null);
  const stageWidth = ref(1240);
  const stageHeight = ref(0);
  const stageScale = ref(1);
  const fitted = ref(false);
  let fitFrame = 0;
  let disposed = false;
  const cleanups: (() => void)[] = [];
  onUnmounted(() => {
    disposed = true;
    cancelAnimationFrame(fitFrame);
    for (const cleanup of cleanups) cleanup();
  });
  let touch: {x: number; y: number} | null = null;
  const total = pitchSlides.length;
  // Measure the complete translated deck. Every slide shares one scale, so
  // switching pages never changes the type sizes or clips longer copy.
  async function fitSlides() {
    if (disposed || !fitArea.value || !measurement.value) return;
    await nextTick();
    if (disposed || !fitArea.value || !measurement.value) return;
    const width = Math.max(1, Math.min(1240, Math.floor(fitArea.value.clientWidth)));
    const availableHeight = Math.max(1, fitArea.value.clientHeight - 2);
    const measure = (scale: number) => {
      measurement.value!.style.width = `${width / scale}px`;
      return Math.ceil(Math.max(...Array.from(measurement.value!.children,
        element => element.getBoundingClientRect().height)));
    };
    let scale = 1;
    if (measure(scale) > availableHeight) {
      let low = 0;
      let high = 1;
      // Compensate the layout width when scaling, so small screens keep their
      // usable line length instead of gaining unnecessary empty side margins.
      for (let attempt = 0; attempt < 10; attempt++) {
        const candidate = (low + high) / 2;
        if (measure(candidate) * candidate <= availableHeight) low = candidate;
        else high = candidate;
      }
      scale = low || 1 / 1024;
    }
    stageHeight.value = measure(scale);
    stageWidth.value = width / scale;
    stageScale.value = scale;
    fitted.value = true;
  }
  function scheduleFit() {
    cancelAnimationFrame(fitFrame);
    fitFrame = requestAnimationFrame(() => void fitSlides());
  }
  watch(localizedSlides, scheduleFit, {flush: 'post'});
  function go(next: number) {
    index.value = Math.max(0, Math.min(total - 1, next));
    const hash = '#' + (index.value + 1);
    if (route.hash !== hash) void router.replace({hash});
  }
  watch(() => route.hash, hash => {
    const page = Number(hash.slice(1));
    go(Number.isInteger(page) && page >= 1 && page <= total ? page - 1 : 0);
  }, {immediate: true});
  watchEffect(() => {
    document.title = `${tr(pitchSlides[index.value].title).replace(/\n/g, ' ')} | LEOPNT 路演`;
  });
  onMounted(() => {
    const observer = new ResizeObserver(scheduleFit);
    if (fitArea.value) observer.observe(fitArea.value);
    if (measurement.value) observer.observe(measurement.value);
    cleanups.push(() => observer.disconnect());
    void document.fonts.ready.then(() => { if (!disposed) scheduleFit(); });
    scheduleFit();
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (event.key === ' ' && target instanceof HTMLElement && target.closest('button, a')) return;
      if (event.key === 'Escape' && overview.value) {
        event.preventDefault();
        overview.value = false;
        return;
      }
      if (event.key === 'Escape' && document.fullscreenElement) {
        void document.exitFullscreen();
        return;
      }
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown' || event.key === 'PageDown' || event.key === ' ') {
        event.preventDefault();
        go(index.value + 1);
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp' || event.key === 'PageUp') {
        event.preventDefault();
        go(index.value - 1);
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
        overview.value = !overview.value;
      }
    };
    window.addEventListener('keydown', onKey);
    cleanups.push(() => window.removeEventListener('keydown', onKey));
    const sync = () => { fullscreen.value = Boolean(document.fullscreenElement); };
    document.addEventListener('fullscreenchange', sync);
    cleanups.push(() => document.removeEventListener('fullscreenchange', sync));
  });
  async function toggleFullscreen() {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen?.();
  }
  return () => {
    const slide = pitchSlides[index.value];
    const activeAct = actInfo(slide.act);
    const localizedSlide = localizedSlides.value[index.value];
    const {palette} = theme;
    return <div class="pitch-page" data-slide={index.value + 1} data-act={slide.act}
      data-fitted={fitted.value} style={{'--pitch-width': `${stageWidth.value}px`, '--pitch-height': `${stageHeight.value}px`, '--pitch-scale': stageScale.value}}>
      <PitchScene mode={localizedSlide.visual} act={slide.act} />
      <div class="pitch-wash" aria-hidden="true" />
      <nav class="pitch-acts" aria-label={t('章节', 'Chapters')}>
        {acts.map((item) => {
          const active = item.id === slide.act;
          return <button type="button" key={item.id} class={active ? 'is-active' : undefined}
            aria-current={active ? 'step' : undefined}
            data-label={`${item.index} ${t(item.zh, item.en)}`}
            onClick={() => go(actStart(item.id))}>
            <span>{item.index}</span>
          </button>;
        })}
      </nav>
      <header class="pitch-topbar">
        <RouterLink class="pitch-brand" to="/" aria-label={t('返回 LEOPNT 首页', 'Back to LEOPNT home')}>
          <img src={themeAsset(palette.name, 'icon-on-dark')} width={34} height={34} alt="" />
          <span>LEO<b>PNT</b><small>{t('开源项目融资交流', 'OPEN-SOURCE FUNDING')}</small></span>
        </RouterLink>
        <div class="pitch-top-actions">
          <span class="pitch-deck-label">{t('演示文稿', 'DECK')} · {String(index.value + 1).padStart(2, '0')} / {total}</span>
          <span class="pitch-act-label">{activeAct.index} · {t(activeAct.zh, activeAct.en)}</span>

          <button type="button" onClick={() => overview.value = true} aria-label={t('打开目录', 'Open slide overview')}><LayoutGrid />{t('目录', 'Overview')}</button>
          <button type="button" onClick={() => void toggleFullscreen()} aria-label={fullscreen.value ? t('退出全屏', 'Exit fullscreen') : t('全屏', 'Fullscreen')}>
            {fullscreen.value ? <Minimize2 /> : <Maximize2 />}{fullscreen.value ? t('退出', 'Exit') : t('全屏', 'Fullscreen')}
          </button>
          <RouterLink to="/" aria-label={t('返回网站', 'Back to website')}><Home />{t('返回网站', 'Website')}</RouterLink>
        </div>
      </header>

      <main class="pitch-viewport" onTouchstart={(event) => {
        const point = event.touches[0];
        touch = {x: point.clientX, y: point.clientY};
      }} onTouchend={(event) => {
        const start = touch;
        if (!start) return;
        const point = event.changedTouches[0];
        const dx = point.clientX - start.x;
        const dy = point.clientY - start.y;
        touch = null;
        if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy)) return;
        go(index.value + (dx < 0 ? 1 : -1));
      }}>
        <div class="pitch-fit-area" ref={fitArea}>
          <div class="pitch-stage">
            <Slide key={localizedSlide.id} slide={localizedSlide} page={index.value + 1} total={total} />
          </div>
        </div>
      </main>
      <div class="pitch-measure" ref={measurement} aria-hidden="true" inert>
        {localizedSlides.value.map((item, itemIndex) => <Slide key={item.id} slide={item} page={itemIndex + 1} total={total} />)}
      </div>

      <footer class="pitch-controls">
        <div class="pitch-progress" aria-hidden="true">
          <i style={{width: `${((index.value + 1) / total) * 100}%`}} />
          {acts.map((item) => <span key={item.id} class="pitch-progress-tick" style={{left: `${(actStart(item.id) / total) * 100}%`}} />)}
        </div>
        <div class="pitch-control-row">
          <button type="button" onClick={() => go(index.value - 1)} disabled={index.value === 0} aria-label={t('上一页', 'Previous slide')}><ChevronLeft /></button>
          <span class="pitch-counter"><b>{String(index.value + 1).padStart(2, '0')}</b> / {String(total).padStart(2, '0')}</span>
          <span class="pitch-act-name">{activeAct.index} · {t(activeAct.zh, activeAct.en)}</span>
          <button type="button" onClick={() => go(index.value + 1)} disabled={index.value === total - 1} aria-label={t('下一页', 'Next slide')}><ChevronRight /></button>
          <span class="pitch-hint">{t('← → 翻页 · F 全屏 · O 目录', '← → navigate · F fullscreen · O overview')}</span>
          <button type="button" class="pitch-overview-button" onClick={() => overview.value = true}><LayoutGrid />{t('全部页面', 'All slides')}</button>
          <a class="pitch-version" href={RELEASE_URL} target="_blank" rel="noreferrer" title={t(`当前版本 v${APP_VERSION}`, `Current version v${APP_VERSION}`)}>v{APP_VERSION}</a>
        </div>
      </footer>

      {overview.value && <div class="pitch-overview" role="dialog" aria-modal="true" aria-label={t('路演目录', 'Slide overview')}>
        <div class="pitch-overview-panel">
          <header><div><span>LEOPNT · OPEN-SOURCE FUNDING</span><h2>{t('路演目录', 'Slide overview')}</h2></div>
            <button type="button" onClick={() => overview.value = false} aria-label={t('关闭目录', 'Close overview')}><X /></button></header>
          <nav class="pitch-overview-grid" aria-label={t('选择页面', 'Choose a slide')}>
            {pitchSlides.map((item, itemIndex) => <button type="button" key={item.id} data-act={item.act} aria-current={itemIndex === index.value ? 'page' : undefined}
              onClick={() => {go(itemIndex); overview.value = false;}}>
              <span>{String(itemIndex + 1).padStart(2, '0')}</span>
              <strong>{tr(item.title).replace(/\n/g, ' ')}</strong>
              <small>{actInfo(item.act).index} · {tr(item.kicker)}</small>
            </button>)}
          </nav>
        </div>
      </div>}
    </div>;
  };
}, {name: 'PitchDeck'});
