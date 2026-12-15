import {RouterLink} from 'vue-router';
import {defineComponent, shallowRef, computed, watch, nextTick, onMounted, onBeforeUnmount, type CSSProperties} from 'vue';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  CircleHelp,
  Database,
  Focus,
  Minus,
  Orbit,
  Pause,
  Play,
  Plus,
  Radio,
  Search,
  Tags,
} from '@lucide/vue';
import {useCatalog} from './catalog-provider';
import {ToolbarMenu} from './toolbar-menu';
import {OrbitNetwork} from './orbit-network';
import {OrbitBranches} from './orbit-branches';
import {ATLAS_OVERVIEW_EVENT, buildOrbitGroups} from '@/lib/orbit-explorer';
import type {OrbitRecord} from '@/lib/starlink';
import {localeTag, useLanguage} from '@/lib/i18n';
import {APP_VERSION, RELEASE_URL} from '@/lib/version';
import './orbit-explorer.css';

export const OrbitExplorer = defineComponent(
  () => {
    const language = useLanguage();
    const catalogState = useCatalog();
    const groups = computed(() => (catalogState.catalog ? buildOrbitGroups(catalogState.catalog.records) : []));
    const activeId = shallowRef<string | null>(null);
    const inBranch = shallowRef(false);
    const record = shallowRef<OrbitRecord | null>(null);
    const zoom = shallowRef(1);
    const labels = shallowRef(true);
    const animated = shallowRef(true);
    const tour = shallowRef(false);
    const replay = shallowRef(0);
    const reduceMotion = shallowRef(false);
    const query = shallowRef('');
    const searchOpen = shallowRef(false);
    const input = shallowRef<HTMLInputElement | null>(null);
    const returnFocus = shallowRef<HTMLElement | SVGElement | null>(null);
    const branchRegion = shallowRef<HTMLDivElement | null>(null);
    const demoButton = shallowRef<HTMLButtonElement | null>(null);
    const selected = computed(() => groups.value.find((group) => group.id === activeId.value));
    const tourGroup = computed(() =>
      groups.value.reduce<(typeof groups.value)[number] | undefined>(
        (largest, group) => (!largest || group.count > largest.count ? group : largest),
        undefined,
      ),
    );
    const date = computed(() => {
      if (!catalogState.catalog) return '—';
      return new Intl.DateTimeFormat(localeTag(language.locale), {
        year: 'numeric',
        month: language.locale === 'en' ? 'short' : '2-digit',
        day: '2-digit',
        timeZone: 'Asia/Shanghai',
      })
        .format(new Date(catalogState.catalog.fetchedAt))
        .replaceAll('/', '.');
    });
    const demoLabel = computed(() =>
      tour.value ? language.t('停止演示', 'Stop tour') : language.t('播放演示', 'Play tour'),
    );
    const sourceLabel = computed(() => language.t('星历数据', 'Orbit data'));
    const searchLabel = computed(() => language.t('搜索卫星名称或 NORAD 编号', 'Search by name or NORAD ID'));
    const labelToggle = computed(() => language.t('显示节点标签', 'Show node labels'));
    const resetZoom = computed(() => language.t('还原比例', 'Reset zoom'));
    const motionLabel = computed(() =>
      animated.value
        ? language.t('暂停星图动效', 'Pause map animation')
        : language.t('播放星图动效', 'Play map animation'),
    );
    const term = computed(() => query.value.trim().toLowerCase());
    const hits = computed(() => {
      if (!term.value) return [];
      const buckets: {record: OrbitRecord; groupId: string}[][] = [[], [], []];
      for (const group of groups.value) {
        for (const item of group.records) {
          const name = item.name.toLowerCase();
          const norad = String(item.noradId);
          if (!name.includes(term.value) && !norad.includes(term.value)) continue;
          const suffix = name.replace(/^starlink[-\s]+/, '');
          const rank = [name, norad, suffix].includes(term.value)
            ? 0
            : [name, norad, suffix].some((value) => value.startsWith(term.value))
              ? 1
              : 2;
          if (buckets[rank].length < 6) buckets[rank].push({record: item, groupId: group.id});
        }
      }
      return buckets.flat().slice(0, 6);
    });

    const cleanups: (() => void)[] = [];
    onBeforeUnmount(() => { for (const cleanup of cleanups) cleanup(); });

    onMounted(() => {
      const media = window.matchMedia('(prefers-reduced-motion: reduce)');
      const update = () => (reduceMotion.value = media.matches);
      update();
      media.addEventListener('change', update);
      cleanups.push(() => media.removeEventListener('change', update));
    });

    watch(
      [activeId, inBranch, animated, reduceMotion],
      (_value, _previous, onCleanup) => {
        if (!activeId.value || inBranch.value) return;
        const timer = window.setTimeout(
          () => (inBranch.value = true),
          animated.value && !reduceMotion.value ? 455 : 0,
        );
        onCleanup(() => window.clearTimeout(timer));
      },
      {immediate: true, flush: 'post'},
    );

    watch(
      [inBranch, tour],
      () => {
        if (inBranch.value && !tour.value) branchRegion.value?.focus({preventScroll: true});
      },
      {immediate: true, flush: 'post'},
    );

    watch(
      [tour, tourGroup],
      (_value, _previous, onCleanup) => {
        const group = tourGroup.value;
        if (!tour.value || !group) return;
        const stopOnInput = (event: Event) => {
          if (event.target instanceof Element && event.target.closest('.workspace-language')) return;
          if (
            (event instanceof KeyboardEvent && event.key === 'Escape') ||
            !(event.target instanceof Element && event.target.closest('.atlas-demo'))
          )
            tour.value = false;
        };
        document.addEventListener('pointerdown', stopOnInput, true);
        document.addEventListener('keydown', stopOnInput, true);
        const enter = window.setTimeout(() => (activeId.value = group.id), 3850);
        const inspect = window.setTimeout(() => (record.value = group.records[0]), 8300);
        const finish = window.setTimeout(() => {
          inBranch.value = false;
          activeId.value = null;
          record.value = null;
          tour.value = false;
          demoButton.value?.focus({preventScroll: true});
        }, 13200);
        onCleanup(() => {
          [enter, inspect, finish].forEach(window.clearTimeout);
          document.removeEventListener('pointerdown', stopOnInput, true);
          document.removeEventListener('keydown', stopOnInput, true);
        });
      },
      {immediate: true, flush: 'post'},
    );

    function playTour() {
      if (tour.value) {
        tour.value = false;
        return;
      }
      inBranch.value = false;
      activeId.value = null;
      record.value = null;
      zoom.value = 1;
      labels.value = true;
      searchOpen.value = false;
      animated.value = true;
      replay.value = replay.value + 1;
      returnFocus.value = demoButton.value;
      tour.value = true;
    }

    function openGroup(id: string, target: OrbitRecord | null = null) {
      if (!inBranch.value && !activeId.value)
        returnFocus.value = document.activeElement as HTMLElement | SVGElement;
      searchOpen.value = false;
      query.value = '';
      record.value = target;
      activeId.value = id;
    }

    function overview() {
      inBranch.value = false;
      activeId.value = null;
      record.value = null;
      zoom.value = 1;
      void nextTick(() => {
        const trigger = returnFocus.value;
        if (trigger?.isConnected) trigger.focus({preventScroll: true});
        else document.querySelector<SVGElement>('.on-portal')?.focus({preventScroll: true});
      });
    }

    onMounted(() => {
      const reset = () => {
        tour.value = false;
        query.value = '';
        searchOpen.value = false;
        overview();
      };
      window.addEventListener(ATLAS_OVERVIEW_EVENT, reset);
      cleanups.push(() => window.removeEventListener(ATLAS_OVERVIEW_EVENT, reset));
    });

    onMounted(() => {
      const onKey = (event: KeyboardEvent) => {
        if (
          event.defaultPrevented ||
          (event.target instanceof Element && event.target.closest('.workspace-header,dialog,[role="dialog"]'))
        )
          return;
        if (event.key === 'Escape') {
          if (searchOpen.value) {
            searchOpen.value = false;
            input.value?.focus();
          } else if (activeId.value) overview();
        }
        if (
          event.key === '/' &&
          !inBranch.value &&
          event.target !== input.value &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.altKey
        ) {
          event.preventDefault();
          input.value?.focus();
        }
      };
      window.addEventListener('keydown', onKey);
      cleanups.push(() => window.removeEventListener('keydown', onKey));
    });

    function resize(value: number) {
      zoom.value = Math.max(0.65, Math.min(2, Number(value.toFixed(2))));
    }

    return () => (
      <div class="atlas-page">
        <div class="atlas-frame">
          <section
            class={'atlas-stage' + (inBranch.value ? ' atlas-stage--branch' : '')}
            aria-label={language.t('交互星座图谱', 'Interactive constellation atlas')}
            data-group={selected.value?.id}
            data-atmosphere-motion={animated.value && !reduceMotion.value}
            style={selected.value ? ({'--atlas-group': selected.value.color} as CSSProperties) : undefined}
          >
            <div class="atlas-atmosphere" aria-hidden="true" />
            <div class="atlas-stage-head">
              <div class="atlas-heading">
                <h1>
                  {inBranch.value && selected.value
                    ? language.t('轨道分组详情', 'Inclination group')
                    : language.t('星链轨道图谱', 'Starlink orbit atlas')}
                </h1>
                <p>
                  {inBranch.value && selected.value
                    ? `${selected.value.label} · ${language.t('卫星目录', 'Satellite catalog')}`
                    : language.t('按轨道倾角探索 Starlink 星座', 'Satellites by orbital inclination')}
                </p>
              </div>
              <div class="atlas-actions">
                <button
                  ref={demoButton}
                  type="button"
                  class="orbit-nav-button atlas-demo"
                  aria-pressed={tour.value}
                  aria-label={demoLabel.value}
                  title={demoLabel.value}
                  disabled={!tourGroup.value}
                  onClick={playTour}
                >
                  {tour.value ? <Pause /> : <Play />}
                  <span>{demoLabel.value}</span>
                </button>
                <ToolbarMenu
                  class="atlas-source"
                  label={sourceLabel.value}
                  trigger={
                    <>
                      <Database />
                      <span>
                        {sourceLabel.value}
                        <time>{date.value}</time>
                      </span>
                      <ChevronDown />
                    </>
                  }
                >
                  <section class="atlas-source-data">
                    <h2>{language.t('星历目录', 'Orbit catalog')}</h2>
                    {catalogState.catalog ? (
                      <>
                        <dl>
                          <div>
                            <dt>{language.t('快照日期', 'Snapshot date')}</dt>
                            <dd>{date.value}</dd>
                          </div>
                          <div>
                            <dt>{language.t('卫星数量', 'Satellites')}</dt>
                            <dd>{catalogState.catalog.count.toLocaleString(localeTag(language.locale))}</dd>
                          </div>
                          <div>
                            <dt>{language.t('原始来源', 'Source')}</dt>
                            <dd>{catalogState.catalog.source}</dd>
                          </div>
                          <div>
                            <dt>{language.t('目录指纹', 'Catalog fingerprint')}</dt>
                            <dd>{catalogState.catalog.id}</dd>
                          </div>
                        </dl>
                        <p>
                          {language.t(
                            '图中连线表示卫星的倾角分组。过境预测使用星历历元前后 72 小时内的数据。',
                            'Lines group satellites by orbital inclination. Pass predictions use data within 72 hours of the orbit epoch.',
                          )}
                        </p>
                      </>
                    ) : (
                      <p>
                        {catalogState.loading
                          ? language.t('正在读取目录…', 'Loading the catalog…')
                          : catalogState.error || language.t('没有可用的目录。', 'No catalog is available.')}
                      </p>
                    )}
                    <RouterLink to="/docs" class="orbit-nav-button">
                      {language.t('查看计算方法', 'View calculation methods')}
                      <ArrowUpRight />
                    </RouterLink>
                  </section>
                </ToolbarMenu>
              </div>
            </div>
            {selected.value && inBranch.value ? (
              <div class="atlas-branches" ref={branchRegion} tabindex={-1}>
                <OrbitBranches
                  groups={groups.value}
                  group={selected.value}
                  onGroup={openGroup}
                  selectedRecord={record.value}
                  onSelect={(value) => {
                    record.value = value;
                  }}
                  onBack={overview}
                  animated={animated.value && !reduceMotion.value}
                />
              </div>
            ) : (
              <>
                <div class="atlas-network">
                  {!!groups.value.length && (
                    <OrbitNetwork
                      key={replay.value}
                      replayOpening={tour.value}
                      groups={groups.value}
                      selectedId={activeId.value}
                      onSelect={openGroup}
                      onSelectRecord={openGroup}
                      zoom={zoom.value}
                      onZoom={resize}
                      showLabels={labels.value}
                      animated={animated.value && !reduceMotion.value}
                    />
                  )}
                </div>
                {!groups.value.length && (
                  <div class="atlas-message" role="status">
                    <Orbit size={28} />
                    <strong>
                      {catalogState.loading
                        ? language.t('正在展开星历目录', 'Loading the orbit catalog')
                        : language.t('暂无可用星图', 'No orbit map available')}
                    </strong>
                    {!catalogState.loading && (
                      <>
                        <p>
                          {catalogState.error ||
                            language.t(
                              '本地目录中没有可展示的卫星。',
                              'The local catalog contains no satellites to display.',
                            )}
                        </p>
                        <button onClick={() => window.location.reload()}>
                          {language.t('重新读取', 'Reload catalog')}
                        </button>
                      </>
                    )}
                  </div>
                )}
                {!!groups.value.length && (
                  <aside
                    class="atlas-index"
                    aria-label={language.t('按轨道倾角选择分组', 'Select an inclination group')}
                  >
                    <span>INCL.</span>
                    <div class="atlas-scale">
                      {groups.value.map((group) => (
                        <button
                          class="orbit-nav-button"
                          key={group.id}
                          title={group.label}
                          aria-label={language.t('展开' + group.label, 'Explore group ' + group.label)}
                          aria-pressed={group.id === activeId.value}
                          onClick={() => openGroup(group.id)}
                        >
                          {group.label}
                        </button>
                      ))}
                    </div>
                  </aside>
                )}
                {!!groups.value.length && (
                  <div class="atlas-controls">
                    <aside class="atlas-legend" aria-label={language.t('图谱图例', 'Map legend')}>
                      <div>
                        <span class="atlas-key atlas-key--core" />
                        {language.t('星座核心', 'Constellation')}
                      </div>
                      <div>
                        <span class="atlas-key atlas-key--group" />
                        {language.t('倾角分组', 'Orbit group')}
                      </div>
                      <div>
                        <span class="atlas-key atlas-key--satellite" />
                        {language.t('卫星样本', 'Sample satellite')}
                      </div>
                    </aside>
                    <div
                      class="atlas-toolbar"
                      role="group"
                      aria-label={language.t('星图视图控制', 'Map controls')}
                    >
                      <button
                        onClick={() => resize(zoom.value - 0.15)}
                        disabled={zoom.value <= 0.65}
                        title={language.t('缩小', 'Zoom out')}
                        aria-label={language.t('缩小星图', 'Zoom out of the map')}
                      >
                        <Minus />
                      </button>
                      <button
                        class="atlas-scale-value"
                        onClick={() => (zoom.value = 1)}
                        aria-label={resetZoom.value}
                        title={resetZoom.value}
                      >
                        {Math.round(zoom.value * 100)}%
                      </button>
                      <button
                        onClick={() => resize(zoom.value + 0.15)}
                        disabled={zoom.value >= 2}
                        title={language.t('放大', 'Zoom in')}
                        aria-label={language.t('放大星图', 'Zoom in on the map')}
                      >
                        <Plus />
                      </button>
                      <i />
                      <button
                        aria-label={labelToggle.value}
                        aria-pressed={labels.value}
                        title={labelToggle.value}
                        onClick={() => (labels.value = !labels.value)}
                      >
                        <Tags />
                      </button>
                      <button
                        aria-label={motionLabel.value}
                        aria-pressed={animated.value && !reduceMotion.value}
                        title={
                          reduceMotion.value
                            ? language.t('已跟随系统减少动态效果', 'Reduced motion is enabled on your device')
                            : motionLabel.value
                        }
                        disabled={reduceMotion.value}
                        onClick={() => (animated.value = !animated.value)}
                      >
                        {animated.value && !reduceMotion.value ? <Pause /> : <Play />}
                      </button>
                    </div>
                    <div
                      class="atlas-dock"
                      onFocusout={(event: FocusEvent) => {
                        if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null))
                          searchOpen.value = false;
                      }}
                    >
                      <div class="atlas-readouts">
                        <div>
                          <span>{language.t('目录卫星', 'Satellites')}</span>
                          <strong>
                            {catalogState.catalog
                              ? catalogState.catalog.count.toLocaleString(localeTag(language.locale))
                              : '—'}
                          </strong>
                        </div>
                        <div>
                          <span>{language.t('轨道分组', 'Groups')}</span>
                          <strong>
                            {catalogState.catalog ? String(groups.value.length).padStart(2, '0') : '—'}
                          </strong>
                        </div>
                        <div>
                          <span>{language.t('星历格式', 'Format')}</span>
                          <strong>{catalogState.catalog?.format.split(/[ -]/)[0].toUpperCase() || '—'}</strong>
                        </div>
                      </div>
                      <div class="atlas-search-area">
                        <form
                          class="atlas-search"
                          onSubmit={(event) => {
                            event.preventDefault();
                            if (hits.value.length) openGroup(hits.value[0].groupId, hits.value[0].record);
                            else input.value?.focus();
                          }}
                        >
                          <Search size={15} />
                          <input
                            ref={input}
                            aria-label={searchLabel.value}
                            placeholder={searchLabel.value}
                            value={query.value}
                            onInput={(event) => {
                              query.value = (event.currentTarget as HTMLInputElement).value;
                              searchOpen.value = true;
                            }}
                            onFocus={() => (searchOpen.value = true)}
                          />
                          {term.value ? (
                            <button
                              aria-label={language.t('打开首个匹配卫星', 'Open the first matching satellite')}
                              disabled={!hits.value.length}
                            >
                              <ArrowUpRight size={14} />
                            </button>
                          ) : (
                            <kbd>/</kbd>
                          )}
                        </form>
                        {searchOpen.value && term.value && (
                          <div class="atlas-hits" aria-label={language.t('搜索结果', 'Search results')}>
                            {hits.value.length ? (
                              hits.value.map((hit) => (
                                <button
                                  key={hit.record.noradId}
                                  onClick={() => openGroup(hit.groupId, hit.record)}
                                >
                                  <Radio size={13} />
                                  <strong>{hit.record.name}</strong>
                                  <span>{hit.record.noradId}</span>
                                  <ArrowUpRight size={13} />
                                </button>
                              ))
                            ) : (
                              <p role="status">
                                {language.t(
                                  '没有匹配的卫星，试试名称或 NORAD 编号。',
                                  'No satellites match. Try a name or NORAD ID.',
                                )}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
          <footer class="atlas-footer">
            <span>
              <i class={catalogState.catalog ? 'is-loaded' : ''} />
              {catalogState.catalog
                ? language.t('本地星历已载入', 'Local catalog loaded')
                : catalogState.loading
                  ? language.t('读取本地星历', 'Loading local catalog')
                  : language.t('本地星历不可用', 'Local catalog unavailable')}
            </span>
            <span class="atlas-hint">
              {inBranch.value ? <ArrowDownRight /> : <Focus />}
              {inBranch.value
                ? language.t('选择卫星查看轨道参数', 'Select a satellite to see its orbital elements')
                : language.t('选择节点展开轨道分组', 'Select a node to explore its orbit group')}
            </span>
            <a
              class="atlas-version"
              href={RELEASE_URL}
              target="_blank"
              rel="noreferrer"
              title={language.t(`当前版本 v${APP_VERSION}`, `Current version v${APP_VERSION}`)}
            >
              v{APP_VERSION}
            </a>
            <RouterLink class="orbit-nav-button" to="/guide">
              <CircleHelp />
              {language.t('认识低轨导航', 'LEO navigation guide')}
              <ArrowUpRight />
            </RouterLink>
          </footer>
        </div>
      </div>
    );
  },
  {name: 'OrbitExplorer'},
);
