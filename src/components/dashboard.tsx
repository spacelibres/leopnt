import {useLanguage} from '@/lib/i18n';
import {analysisMessage, reportInference} from '@/lib/analysis-copy';
import {RouterLink, useRoute} from 'vue-router';
import {defineAsyncComponent, defineComponent, shallowRef, computed, watch} from 'vue';
import {
  ArrowUpRight,
  Satellite as SatelliteIcon,
  MapPin,
  Search,
  Clock3,
  Pause,
  Play,
} from '@lucide/vue';
import {observe, isFresh, formatTime, stateAt, MAX_AGE_HOURS} from '@/lib/starlink';
import {useCatalog, CatalogNotice} from './catalog-provider';
import {useAnalysis} from '@/hooks/use-analysis';
import {useIpLocation} from '@/hooks/use-ip-location';
import {WindowTable} from './window-table';
import './orbit-instruments.css';
const Globe = defineAsyncComponent({
  loader: () => import('./globe').then((module) => module.Globe),
  loadingComponent: () => (
    <div class="globe-stage globe-loading">
      <div class="loading-orbit" />
    </div>
  ),
});
const RAD_TO_DEG = 180 / Math.PI;
const formatCoordinate = (radians: number, positive: string, negative: string) =>
  `${Math.abs(radians * RAD_TO_DEG).toFixed(4)}° ${radians >= 0 ? positive : negative}`;

export const Dashboard = defineComponent(
  (props: {consoleMode?: boolean}) => {
    const language = useLanguage();
    const catalogState = useCatalog(),
      records = computed(() => catalogState.catalog?.records ?? []);
    const geo = useIpLocation();
    const observer = computed(() =>
      geo.location ? {lat: geo.location.latitude, lon: geo.location.longitude, height: 0} : null,
    );
    const base = shallowRef<number | null>(null),
      seconds = shallowRef(0),
      playing = shallowRef(true),
      speed = shallowRef(60),
      selected = shallowRef<number | null>(null),
      zoom = shallowRef(0),
      search = shallowRef('');
    const analysis = useAnalysis();
    const route = useRoute();
    watch(
      [records, () => route.query.sat],
      () => {
        if (!records.value.length) return;
        const requested = records.value.find((record) => record.noradId === Number(route.query.sat));
        selected.value = (requested ?? records.value[0]).noradId;
      },
      {immediate: true},
    );
    const referenceTime = computed(() =>
      catalogState.catalog ? Date.parse(catalogState.catalog.latestEpoch) : null,
    );
    const historical = shallowRef(false);
    watch(
      referenceTime,
      () => {
        if (referenceTime.value === null) return;
        const now = Date.now();
        const stale = Math.abs(now - referenceTime.value) > MAX_AGE_HOURS * 3600000;
        base.value = stale ? referenceTime.value : now;
        historical.value = stale;
      },
      {immediate: true, flush: 'post'},
    );
    watch(
      [() => catalogState.catalog, base, observer],
      () => {
        if (!catalogState.catalog || base.value === null || !observer.value) return;
        analysis.run(catalogState.catalog.records, {
          ...observer.value,
          start: base.value,
          minutes: 60,
          minElevation: 10,
          frequencyGHz: 12,
          stepSeconds: 60,
        });
      },
      {immediate: true, flush: 'post'},
    );
    watch(
      [playing, speed, () => catalogState.catalog],
      (_value, _previous, onCleanup) => {
        if (!playing.value || !catalogState.catalog) return;
        const timer = setInterval(() => (seconds.value = (seconds.value + speed.value / 10) % 3600), 100);
        onCleanup(() => clearInterval(timer));
      },
      {immediate: true, flush: 'post'},
    );
    const time = computed(() => (base.value ?? 0) + seconds.value * 1000);
    const sat = computed(() => records.value.find((s) => s.noradId === selected.value));
    const observation = computed(() =>
      sat.value && observer.value && isFresh(sat.value, time.value)
        ? observe(sat.value, time.value, observer.value)
        : null,
    );
    const currentGeometry = computed(() =>
      analysis.report && analysis.report.geometry.length
        ? analysis.report.geometry[Math.min(Math.floor(seconds.value / 60), analysis.report.geometry.length - 1)]
        : undefined,
    );
    const visible = computed(() => currentGeometry.value?.visible ?? null);
    const filtered = computed(() => analysis.report?.windows.filter((w) => w.end > time.value) ?? []);
    const choices = computed(() =>
      records.value
        .filter((r) => `${r.name} ${r.noradId}`.toLowerCase().includes(search.value.toLowerCase()))
        .slice(0, 80),
    );
    const selectedState = computed(() =>
      sat.value && isFresh(sat.value, time.value) ? stateAt(sat.value, time.value) : null,
    );
    const place = computed(() =>
      geo.location
        ? [geo.location.city, geo.location.region, geo.location.country].filter(Boolean).join(' · ') ||
          language.t('当前网络位置', 'Current network location')
        : '',
    );
    const stationLabel = computed(() =>
      geo.loading
        ? language.t('正在通过 IP 地址定位', 'Locating from your IP address')
        : geo.location
          ? place.value
          : language.t('IP 定位不可用', 'IP location unavailable'),
    );
    const coordinates = computed(() =>
      geo.location
        ? `${Math.abs(geo.location.latitude).toFixed(4)}° ${geo.location.latitude < 0 ? 'S' : 'N'} · ${Math.abs(geo.location.longitude).toFixed(4)}° ${geo.location.longitude < 0 ? 'W' : 'E'}`
        : '',
    );

    const entries = computed(() => {
      const state = selectedState.value;
      const speed = state ? Math.hypot(state.velocity.x, state.velocity.y, state.velocity.z) : null;
      return [
        [
          language.t('轨道高度', 'Orbital altitude'),
          state ? state.geodetic.height.toFixed(2) + ' km' : '—',
        ],
        [
          language.t('速度', 'Speed'),
          speed === null ? '—' : speed.toFixed(4) + ' km/s',
        ],
        [
          language.t('星下点纬度', 'Sub-satellite latitude'),
          state ? formatCoordinate(state.geodetic.latitude, 'N', 'S') : '—',
        ],
        [
          language.t('星下点经度', 'Sub-satellite longitude'),
          state ? formatCoordinate(state.geodetic.longitude, 'E', 'W') : '—',
        ],
        [
          language.t('本机仰角', 'Elevation at your location'),
          observation.value ? observation.value.elevation.toFixed(1) + '°' : '—',
        ],
        [
          language.t('本机方位角', 'Azimuth at your location'),
          observation.value ? observation.value.azimuth.toFixed(1) + '°' : '—',
        ],
        [language.t('斜距', 'Slant range'), observation.value ? observation.value.rangeKm.toFixed(1) + ' km' : '—'],
        [
          language.t('几何多普勒 · 12 GHz', 'Geometric Doppler · 12 GHz'),
          observation.value ? (observation.value.dopplerHz / 1000).toFixed(1) + ' kHz' : '—',
        ],
      ];
    });
    const metrics = computed(() => [
      [
        language.t('目录卫星', 'Catalog satellites'),
        catalogState.catalog?.count.toLocaleString(language.locale) ?? '—',
      ],
      [language.t('本机可见', 'Visible from your location'), visible.value === null ? '—' : String(visible.value)],
      [
        language.t('剩余过境窗口', 'Upcoming passes'),
        analysis.busy ? analysis.progress + '%' : analysis.report ? String(filtered.value.length) : '—',
      ],
      [language.t('当前 GDOP', 'Current GDOP'), currentGeometry.value?.gdop?.toFixed(2) ?? '—'],
    ]);
    return () => (
      <div class="telemetry-page">
        <section class="telemetry-stage instrument-surface" aria-labelledby="console-title">
          <header class="telemetry-heading">
            <h1 id="console-title">
              <em>Starlink</em> {language.t('星座控制台', 'Observatory')}
            </h1>
            <p>
              <MapPin size={13} />
              {stationLabel.value} {coordinates.value && <span>{coordinates.value}</span>}
              <button
                type="button"
                class="orbit-nav-button telemetry-relocate"
                onClick={geo.refresh}
                disabled={geo.loading}
              >
                {geo.loading ? language.t('定位中', 'Locating') : language.t('重新定位', 'Locate again')}
              </button>
            </p>
            {!geo.loading && !geo.location && (
              <div class="epoch-label orbit-epoch-note" role="alert">
                <MapPin size={13} />
                <span>
                  {language.t(
                    '无法通过 IP 地址定位；请检查网络后重试。',
                    'Could not determine your location from your IP address. Check your connection and try again.',
                  )}
                </span>
              </div>
            )}
            {historical.value && referenceTime.value !== null ? (
              <div class="epoch-label orbit-epoch-note" role="status">
                <Clock3 size={13} />
                <span>
                  {language.t('历史星历回放 ·', 'Epoch replay ·')}{' '}
                  {formatTime(referenceTime.value, true, language.locale)} {language.t('CST', 'UTC+8')}
                </span>
              </div>
            ) : (
              <CatalogNotice />
            )}
          </header>
          <div class="telemetry-plot">
            <div class="telemetry-world">
              {catalogState.catalog && base.value !== null ? (
                <Globe
                  time={time.value}
                  records={records.value}
                  selected={selected.value}
                  showOrbits={true}
                  zoom={zoom.value}
                  onSelect={(value) => {
                    selected.value = value;
                  }}
                  onZoom={(delta) => {
                    const next = Math.max(-5, Math.min(14, zoom.value + delta));
                    if (next === zoom.value) return false;
                    zoom.value = next;
                    return true;
                  }}
                  interactive={props.consoleMode}
                  station={observer.value}
                />
              ) : (
                <div class="globe-loading">
                  {!catalogState.error && <div class="loading-orbit" />}
                  <span>
                    {catalogState.error
                      ? language.t('星历暂不可用', 'Orbital elements unavailable')
                      : language.t('正在读取本地星历', 'Loading local orbital elements')}
                  </span>
                </div>
              )}
            </div>
            <div class="telemetry-legend">
              <span>
                <i />
                {language.t('全量有效星历', 'Valid catalog objects')}
              </span>
              <span>
                <i />
                {language.t('选中卫星轨迹', 'Selected orbit')}
              </span>
              <span>
                <i />
                {language.t('本机观测站', 'Your station')}
              </span>
              <small>SGP4 · WGS84</small>
            </div>
          </div>
          <aside class="telemetry-inspector" aria-label={language.t('选中卫星详情', 'Selected satellite details')}>
            <h2>
              <SatelliteIcon size={22} />
              {sat.value?.name ?? language.t('等待星历', 'Awaiting orbital elements')}
            </h2>
            <span class="instrument-id">NORAD {selected.value ?? '—'}</span>
            <dl>
              {entries.value.map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <label for="sat-search">
              <Search size={14} />
              {language.t('查找卫星', 'Find satellite')}
            </label>
            <input
              id="sat-search"
              value={search.value}
              onInput={(e) => (search.value = (e.currentTarget as HTMLInputElement).value)}
              placeholder={language.t('卫星名称或 NORAD 编号', 'Satellite name or NORAD ID')}
            />
            <label class="sr-only" for="satellite-picker">
              {language.t('选择 Starlink 卫星', 'Select a Starlink satellite')}
            </label>
            <select
              id="satellite-picker"
              value={selected.value ?? ''}
              onChange={(e) => (selected.value = Number((e.currentTarget as HTMLInputElement).value))}
            >
              {sat.value && !choices.value.some((r) => r.noradId === selected.value) && (
                <option value={sat.value.noradId}>{sat.value.name}</option>
              )}
              {choices.value.map((r) => (
                <option key={r.noradId} value={r.noradId}>
                  {r.name} / {r.noradId}
                </option>
              ))}
            </select>
            <small>
              {search.value && !choices.value.length
                ? language.t(
                    '未找到匹配卫星，请调整搜索条件。',
                    'No matching satellites. Try a different name or NORAD ID.',
                  )
                : language.t('选择列表最多显示 80 颗匹配卫星。', 'The list shows up to 80 matching satellites.')}
            </small>
          </aside>
          <div class="telemetry-dock">
            <div class="telemetry-stats">
              {metrics.value.map(([key, value]) => (
                <div key={key}>
                  <span>{key}</span>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
            <div class="telemetry-clock">
              <button
                class="orbit-nav-button"
                aria-label={
                  playing.value
                    ? language.t('暂停播放', 'Pause playback')
                    : language.t('播放时间', 'Play timeline')
                }
                disabled={!catalogState.catalog}
                onClick={() => {
                  if (seconds.value >= 3600) seconds.value = 0;
                  playing.value = !playing.value;
                }}
              >
                {playing.value ? <Pause size={15} /> : <Play size={15} />}
              </button>
              <time>
                {base.value !== null ? formatTime(time.value, false, language.locale) : '—'}{' '}
                <small>{language.t('CST', 'UTC+8')}</small>
              </time>
              <label class="sr-only" for="timeline">
                {language.t('模拟时间', 'Simulation time')}
              </label>
              <input
                id="timeline"
                type="range"
                min="0"
                max="3600"
                step="5"
                value={seconds.value}
                onInput={(e) => (seconds.value = Number((e.currentTarget as HTMLInputElement).value))}
              />
              <span>+1 h</span>
              <select
                aria-label={language.t('播放倍速', 'Playback speed')}
                value={speed.value}
                onChange={(e) => (speed.value = Number((e.currentTarget as HTMLInputElement).value))}
              >
                <option value={1}>1×</option>
                <option value={10}>10×</option>
                <option value={60}>60×</option>
              </select>
            </div>
          </div>
        </section>
        {analysis.error && (
          <p class="error-message" role="alert">
            {analysisMessage(analysis.error, language.locale)}
          </p>
        )}
        <div class="telemetry-reports">
          <section class="instrument-sheet">
            <header>
              <h2>{language.t('本机过境窗口', 'Passes over your location')}</h2>
              <RouterLink class="orbit-nav-button" to="/opportunities">
                {language.t('完整分析', 'Full analysis')}
                <ArrowUpRight size={14} />
              </RouterLink>
            </header>
            <p>
              {analysis.busy
                ? language.t(
                    `正在传播全量星历 ${analysis.progress}%`,
                    `Propagating the full catalog · ${analysis.progress}%`,
                  )
                : language.t(
                    '未来一小时 · IP 定位站点 · 最低仰角 10° · * 表示窗口在分析边界截断',
                    'Next hour · IP-located station · Minimum elevation 10° · * marks a window clipped to the analysis interval',
                  )}
            </p>
            <WindowTable
              windows={filtered.value.slice(0, 4)}
              compact={true}
              emptyMessage={
                catalogState.error
                  ? language.t('星历暂不可用', 'Orbital elements unavailable.')
                  : analysis.busy
                    ? language.t('正在计算过境窗口…', 'Computing passes…')
                    : !catalogState.catalog
                      ? language.t('等待星历目录载入。', 'Waiting for the local catalog.')
                      : undefined
              }
            />
          </section>
          <section class="instrument-sheet">
            <header>
              <h2>{language.t('计算与推断', 'Orbital geometry')}</h2>
              <RouterLink class="orbit-nav-button" to="/docs">
                {language.t('计算模型', 'Calculation model')}
                <ArrowUpRight size={14} />
              </RouterLink>
            </header>
            <ul>
              {analysis.report ? (
                reportInference(analysis.report, language.locale)
                  .slice(0, 3)
                  .map((line) => <li key={line}>{line}</li>)
              ) : (
                <li>
                  {language.t(
                    '星历载入后开始计算观测几何。',
                    'Observation geometry is calculated once the catalog loads.',
                  )}
                </li>
              )}
            </ul>
            <p>
              {language.t(
                '实际定位仍需信号与时钟观测。',
                'Positioning also requires signal and clock measurements.',
              )}
            </p>
          </section>
        </div>
      </div>
    );
  },
  {name: 'Dashboard', props: {consoleMode: Boolean}},
);
