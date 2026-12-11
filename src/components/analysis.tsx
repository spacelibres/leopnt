import {useLanguage} from '@/lib/i18n';
import {analysisMessage, reportInference, stationName} from '@/lib/analysis-copy';
import {defineComponent, shallowRef, computed, watch, onMounted} from 'vue';
import {
  MapPin,
  ScanLine,
  Download,
  Save,
  Trash2,
  ArrowRight,
  Check,
  Search,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FolderOpen,
  Square,
} from '@lucide/vue';
import {formatTime, localDateInput, validateAnalysis, MAX_AGE_HOURS, type AnalysisSettings} from '@/lib/starlink';
import {downloadFile, toCsv} from '@/lib/export';
import {CatalogNotice, useCatalog, type CatalogPayload} from './catalog-provider';
import {WindowTable} from './window-table';
import {ObservationSky} from './observation-sky';
import './orbit-instruments.css';
import {useAnalysis} from '@/hooks/use-analysis';
import {useIpLocation} from '@/hooks/use-ip-location';
type Form = {
  city: string;
  lat: string;
  lon: string;
  height: string;
  start: string;
  hours: string;
  angle: string;
  frequency: string;
  step: string;
};
type SavedTask = {id: string; name: string; settings: Form; catalogId: string};
const customCity = '自定义位置';
const initial: Form = {
  city: '',
  lat: '',
  lon: '',
  height: '0',
  start: '',
  hours: '1',
  angle: '10',
  frequency: '12',
  step: '60',
};
function toSettings(s: Form): AnalysisSettings {
  return {
    lat: Number(s.lat),
    lon: Number(s.lon),
    height: Number(s.height),
    start: Date.parse(`${s.start}+08:00`),
    minutes: Number(s.hours) * 60,
    minElevation: Number(s.angle),
    frequencyGHz: Number(s.frequency),
    stepSeconds: Number(s.step),
  };
}
export const Analysis = defineComponent(
  () => {
    const language = useLanguage();
    const catalogState = useCatalog(),
      analysis = useAnalysis();
    const geo = useIpLocation();
    const locationApplied = shallowRef(false);
    const place = computed(() =>
      geo.location
        ? [geo.location.city, geo.location.region, geo.location.country].filter(Boolean).join(' · ') ||
          language.t('当前网络位置', 'Current network location')
        : '',
    );
    const form = shallowRef<Form>(initial),
      submitted = shallowRef<Form>(initial),
      resultCatalog = shallowRef<Omit<CatalogPayload, 'records'> | null>(null),
      error = shallowRef(''),
      notice = shallowRef(''),
      tasks = shallowRef<SavedTask[]>([]),
      page = shallowRef(0),
      query = shallowRef('');
    onMounted(() => {
      try {
        const data = JSON.parse(localStorage.getItem('leopnt-starlink-tasks-v1') || '[]');
        if (Array.isArray(data))
          tasks.value = data
            .filter(
              (t) =>
                t &&
                typeof t.id === 'string' &&
                typeof t.name === 'string' &&
                t.settings &&
                typeof t.settings.lat === 'string' &&
                typeof t.settings.start === 'string',
            )
            .slice(0, 20);
      } catch {
        notice.value = '本地任务记录无法读取，可重新保存。';
      }
    });
    const update = (k: keyof Form, v: string) => {
      if (k === 'lat' || k === 'lon') locationApplied.value = true;
      form.value = {...form.value, [k]: v};
    };
    watch(
      () => geo.location,
      () => {
        if (!geo.location || locationApplied.value) return;
        locationApplied.value = true;
        form.value = {
          ...form.value,
          city: geo.location.city || geo.location.region || language.t('当前网络位置', 'Current network location'),
          lat: String(geo.location.latitude),
          lon: String(geo.location.longitude),
        };
      },
      {immediate: true, flush: 'post'},
    );

    const snapshotTime = computed(() =>
      catalogState.catalog ? Date.parse(catalogState.catalog.latestEpoch) : null,
    );
    const snapshotStart = computed(() =>
      snapshotTime.value !== null && Math.abs(Date.now() - snapshotTime.value) > MAX_AGE_HOURS * 3600000
        ? localDateInput(snapshotTime.value)
        : null,
    );
    watch(
      [() => catalogState.catalog, snapshotStart],
      () => {
        if (!catalogState.catalog) return;
        form.value = form.value.start
          ? form.value
          : {...form.value, start: snapshotStart.value || localDateInput(Date.now())};
      },
      {immediate: true, flush: 'post'},
    );
    const analyze = (settings: Form) => {
      try {
        if (!catalogState.catalog) throw new Error('请先载入真实 Starlink 星历。');
        if (
          ['lat', 'lon', 'height', 'hours', 'angle', 'frequency', 'step'].some(
            (k) => !settings[k as keyof Form].trim(),
          )
        )
          throw new Error('请填写完整的计算参数。');
        const parsed = toSettings(settings);
        validateAnalysis(parsed, catalogState.catalog.records.length);
        const {records, ...metadata} = catalogState.catalog;
        resultCatalog.value = metadata;
        submitted.value = {...settings};
        page.value = 0;
        query.value = '';
        error.value = '';
        notice.value = '';
        analysis.run(records, parsed);
      } catch (e) {
        error.value = e instanceof Error ? e.message : '参数无效';
      }
    };
    const persist = (next: SavedTask[]) => {
      try {
        localStorage.setItem('leopnt-starlink-tasks-v1', JSON.stringify(next));
        tasks.value = next;
        return true;
      } catch {
        error.value = '浏览器未允许本地保存。';
        return false;
      }
    };
    const save = () => {
      if (!analysis.report || !resultCatalog.value) return;
      const task = {
        id: crypto.randomUUID(),
        name: `${submitted.value.city || `${submitted.value.lat}, ${submitted.value.lon}`} · ${submitted.value.start.replace('T', ' ')}`,
        settings: submitted.value,
        catalogId: resultCatalog.value.id,
      };
      if (persist([task, ...tasks.value].slice(0, 20)))
        notice.value = '任务参数已保存，重新打开时会使用当时可用的最新目录计算。';
    };
    const taskTitle = (task: SavedTask) => {
      const date = task.settings.start.replace('T', ' ');
      return task.name === `${task.settings.city} · ${date}`
        ? `${task.settings.city ? stationName(task.settings.city, language.locale) : `${task.settings.lat}, ${task.settings.lon}`} · ${date}`
        : task.name;
    };
    const exportResult = (type: 'csv' | 'json') => {
      const {report} = analysis;
      const metadata = resultCatalog.value;
      if (!report || !metadata) return;
      if (type === 'json')
        downloadFile(
          JSON.stringify(
            {
              catalog: {
                ...metadata,
                warning: metadata.warning ? analysisMessage(metadata.warning, language.locale) : metadata.warning,
              },
              timeZone: 'Asia/Shanghai',
              ...report,
              inference: reportInference(report, language.locale),
            },
            null,
            2,
          ),
          'LEOPNT-starlink-analysis.json',
          'application/json;charset=utf-8',
        );
      else {
        const rows = report.windows.map((w) => ({
          satellite: w.satellite,
          norad: w.noradId,
          start: formatTime(w.start, true, language.locale),
          end: formatTime(w.end, true, language.locale),
          duration: w.duration,
          elevation: w.maxElevation,
          range: w.rangeKm,
          doppler: w.dopplerHz,
          clippedStart: w.clippedStart,
          clippedEnd: w.clippedEnd,
          catalog: metadata.id,
          source: metadata.source,
          frequency: report.settings.frequencyGHz,
          step: report.stepSeconds,
          lat: report.settings.lat,
          lon: report.settings.lon,
          height: report.settings.height,
        }));
        downloadFile(
          toCsv(
            rows,
            [
              'satellite',
              'norad',
              'start',
              'end',
              'duration',
              'elevation',
              'range',
              'doppler',
              'clippedStart',
              'clippedEnd',
              'catalog',
              'source',
              'frequency',
              'step',
              'lat',
              'lon',
              'height',
            ],
            [
              language.t('Starlink 名称', 'Starlink name'),
              'NORAD',
              language.t('开始 CST', 'Start UTC+8'),
              language.t('结束 CST', 'End UTC+8'),
              language.t('持续秒数', 'Duration (s)'),
              language.t('峰值仰角°', 'Peak elevation (deg)'),
              language.t('峰值斜距 km', 'Range at peak (km)'),
              language.t('峰值几何多普勒 Hz', 'Geometric Doppler at peak (Hz)'),
              language.t('截断于起点', 'Clipped at start'),
              language.t('截断于终点', 'Clipped at end'),
              language.t('目录指纹', 'Catalog fingerprint'),
              language.t('数据源', 'Data source'),
              language.t('载频 GHz', 'Carrier frequency (GHz)'),
              language.t('采样秒数', 'Sampling interval (s)'),
              language.t('纬度', 'Latitude'),
              language.t('经度', 'Longitude'),
              language.t('站高 m', 'Station height (m)'),
            ],
          ),
          'LEOPNT-starlink-windows.csv',
          'text/csv;charset=utf-8',
        );
      }
      notice.value = `${type.toUpperCase()} 导出已开始，包含星历来源与计算参数。`;
    };
    const filtered = computed(() =>
        (analysis.report?.windows ?? []).filter((w) =>
          `${w.satellite} ${w.noradId}`.toLowerCase().includes(query.value.toLowerCase()),
        ),
      ),
      pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / 10)));
    return () => (
      <div class="observation-page">
        <header class="observation-heading">
          <h1>{language.t('星链观测机会分析', 'Starlink pass analysis')}</h1>
          <nav aria-label={language.t('分析工作区', 'Analysis workspace')}>
            <a href="#station-settings" class="orbit-nav-button">
              <MapPin size={14} />
              {language.t('观测参数', 'Station settings')}
            </a>
            <a href="#station-results" class="orbit-nav-button">
              <ScanLine size={14} />
              {language.t('窗口结果', 'Pass windows')}
            </a>
            <a href="#station-tasks" class="orbit-nav-button">
              <FolderOpen size={14} />
              {language.t('本地任务', 'Saved tasks')}
            </a>
          </nav>
        </header>
        <div class="analysis-catalog-note">
          <CatalogNotice />
          {snapshotStart.value && (
            <button
              type="button"
              class="orbit-nav-button snapshot-time-button"
              disabled={form.value.start === snapshotStart.value}
              onClick={() => {
                if (snapshotStart.value) update('start', snapshotStart.value);
              }}
            >
              <Clock3 size={14} />
              {form.value.start === snapshotStart.value
                ? language.t('已选星历时刻', 'Catalog epoch selected')
                : language.t('使用星历时刻', 'Use catalog epoch')}{' '}
              · {snapshotStart.value.replace('T', ' ')}
            </button>
          )}
        </div>
        <div class="station-layout">
          <ObservationSky
            records={catalogState.catalog?.records}
            angle={Number(form.value.angle)}
            city={
              form.value.city
                ? stationName(form.value.city, language.locale)
                : geo.loading
                  ? language.t('正在定位', 'Locating')
                  : language.t('当前位置', 'Current location')
            }
            lat={form.value.lat.trim() ? Number(form.value.lat) : NaN}
            lon={form.value.lon.trim() ? Number(form.value.lon) : NaN}
            height={form.value.height.trim() ? Number(form.value.height) : NaN}
          />
          <aside class="analysis-settings panel" id="station-settings">
            <div class="panel-heading">
              <div>
                <MapPin size={18} />
                <h2>{language.t('设置观测场景', 'Observation setup')}</h2>
              </div>
            </div>
            <form
              class="analysis-form"
              onSubmit={(e) => {
                e.preventDefault();
                analyze(form.value);
              }}
            >
              <div class="station-location">
                <div>
                  <span>
                    <MapPin size={14} />
                    {language.t('IP 地址定位', 'IP address location')}
                  </span>
                  <strong>
                    {geo.loading
                      ? language.t('正在定位…', 'Locating…')
                      : geo.location
                        ? place.value
                        : language.t('定位不可用', 'Location unavailable')}
                  </strong>
                  {geo.location && (
                    <small>
                      {geo.location.source === 'client-ip'
                        ? language.t('来自当前访问 IP', 'From your visiting IP')
                        : language.t('来自服务器网络', 'From the server network')}
                      {geo.location.ip ? ` · ${geo.location.ip}` : ''}
                    </small>
                  )}
                </div>
                <button
                  type="button"
                  class="orbit-nav-button"
                  disabled={geo.loading}
                  onClick={() => {
                    locationApplied.value = false;
                    geo.refresh();
                  }}
                >
                  <MapPin size={14} />
                  {geo.loading ? language.t('定位中', 'Locating') : language.t('重新定位', 'Locate again')}
                </button>
              </div>
              {!geo.loading && !geo.location && (
                <p class="error-message" role="alert">
                  {geo.error
                    ? language.t(
                        '无法通过 IP 地址获取位置。请检查网络，或手动输入经纬度。',
                        'Unable to determine your location from your IP address. Check your connection or enter coordinates manually.',
                      )
                    : language.t(
                        '无法通过 IP 地址获取位置。',
                        'Unable to determine your location from your IP address.',
                      )}
                </p>
              )}
              <div class="field-pair">
                <label>
                  {language.t('纬度 / °N', 'Latitude / °N')}
                  <input
                    type="number"
                    step="any"
                    min="-90"
                    max="90"
                    required
                    value={form.value.lat}
                    onInput={(e) => {
                      update('lat', (e.currentTarget as HTMLInputElement).value);
                      update('city', customCity);
                    }}
                  />
                </label>
                <label>
                  {language.t('经度 / °E', 'Longitude / °E')}
                  <input
                    type="number"
                    step="any"
                    min="-180"
                    max="180"
                    required
                    value={form.value.lon}
                    onInput={(e) => {
                      update('lon', (e.currentTarget as HTMLInputElement).value);
                      update('city', customCity);
                    }}
                  />
                </label>
              </div>
              <label class="station-half-field">
                {language.t('站高 / m（WGS84 椭球高）', 'WGS84 ellipsoid height / m')}
                <input
                  type="number"
                  min="-500"
                  max="10000"
                  required
                  value={form.value.height}
                  onInput={(e) => update('height', (e.currentTarget as HTMLInputElement).value)}
                />
              </label>
              <label class="station-half-field">
                {language.t('分析时间跨度', 'Time span')}
                <select
                  value={form.value.hours}
                  onChange={(e) => update('hours', (e.currentTarget as HTMLInputElement).value)}
                >
                  <option value="0.25">{language.t('未来 15 分钟', 'Next 15 minutes')}</option>
                  <option value="1">{language.t('未来 1 小时', 'Next hour')}</option>
                  <option value="3">{language.t('未来 3 小时', 'Next 3 hours')}</option>
                  <option value="6">{language.t('未来 6 小时', 'Next 6 hours')}</option>
                  <option value="12">{language.t('未来 12 小时', 'Next 12 hours')}</option>
                  <option value="24">{language.t('未来 24 小时', 'Next 24 hours')}</option>
                </select>
              </label>
              <label>
                {language.t('开始时间 / UTC+8', 'Start time / UTC+8')}
                <input
                  type="datetime-local"
                  required
                  value={form.value.start}
                  onInput={(e) => update('start', (e.currentTarget as HTMLInputElement).value)}
                />
              </label>
              <label>
                {language.t('最低仰角', 'Minimum elevation')}
                <strong class="range-value">{form.value.angle}°</strong>
                <input
                  type="range"
                  min="0"
                  max="90"
                  step="5"
                  value={form.value.angle}
                  onInput={(e) => update('angle', (e.currentTarget as HTMLInputElement).value)}
                />
                <span class="range-labels">
                  <span>{language.t('0° 地平线', '0° horizon')}</span>
                  <span>{language.t('90° 天顶', '90° zenith')}</span>
                </span>
              </label>
              <details class="analysis-advanced">
                <summary>{language.t('传播与采样参数', 'Propagation and sampling')}</summary>
                <div>
                  <label>
                    {language.t('预测多普勒载频 / GHz', 'Doppler carrier frequency / GHz')}
                    <input
                      type="number"
                      min="0.001"
                      max="100"
                      step="any"
                      required
                      value={form.value.frequency}
                      onInput={(e) => update('frequency', (e.currentTarget as HTMLInputElement).value)}
                    />
                  </label>
                  <label>
                    {language.t('采样步长', 'Sampling interval')}
                    <select
                      value={form.value.step}
                      onChange={(e) => update('step', (e.currentTarget as HTMLInputElement).value)}
                    >
                      <option value="5">{language.t('5 秒', '5 s')}</option>
                      <option value="10">{language.t('10 秒', '10 s')}</option>
                      <option value="30">{language.t('30 秒', '30 s')}</option>
                      <option value="60">{language.t('60 秒', '60 s')}</option>
                      <option value="120">{language.t('120 秒', '120 s')}</option>
                    </select>
                  </label>
                  <label>
                    {language.t('分析星座', 'Constellation')}
                    <input value={language.t('Starlink 全量目录', 'Full Starlink catalog')} readonly />
                  </label>
                </div>
                <div class="form-note">
                  {language.t('全量传播，不抽样卫星。', 'All catalog objects are propagated.')}
                  <br />
                  {language.t(
                    '±72 小时星历门限；过期星历明确排除。',
                    'Elements more than 72 hours from their epoch are excluded.',
                  )}
                  <br />
                  {language.t(
                    '12 GHz 是可修改的研究假设，非信道分配声明。',
                    'The 12 GHz default is a configurable research assumption.',
                  )}
                </div>
              </details>
              <button
                class="orbit-nav-button full-width"
                type="submit"
                disabled={
                  !catalogState.catalog || analysis.busy || !form.value.lat.trim() || !form.value.lon.trim()
                }
              >
                <ScanLine size={16} />
                {analysis.busy
                  ? language.t(`计算中 ${analysis.progress}%`, `Calculating ${analysis.progress}%`)
                  : language.t('计算 Starlink 机会', 'Calculate passes')}
                <ArrowRight size={15} />
              </button>
              {analysis.busy && (
                <button type="button" class="orbit-nav-button" onClick={analysis.cancel}>
                  <Square size={13} />
                  {language.t('取消计算', 'Cancel calculation')}
                </button>
              )}
              {(error.value || analysis.error) && (
                <p class="error-message" role="alert">
                  {analysisMessage(error.value || analysis.error, language.locale)}
                </p>
              )}
            </form>
          </aside>
        </div>
        <div class="analysis-results">
          <div class="result-summary">
            <div>
              <h2>
                {analysis.report
                  ? submitted.value.city
                    ? stationName(submitted.value.city, language.locale)
                    : `${submitted.value.lat}, ${submitted.value.lon}`
                  : language.t('等待分析', 'Awaiting analysis')}
                <span class="muted"> / </span>
                {language.t('机会导航评估', 'Navigation assessment')}
              </h2>
              <p>
                <Clock3 size={13} />
                {analysis.report
                  ? language.t(
                      `${formatTime(analysis.report.start, true, language.locale)} 起 · ${submitted.value.hours} 小时 · 仰角 ≥${submitted.value.angle}°`,
                      `${formatTime(analysis.report.start, true, language.locale)} UTC+8 · ${submitted.value.hours} h · Elevation ≥${submitted.value.angle}°`,
                    )
                  : language.t(
                      '设定参数后，开始计算全量 Starlink 目录。',
                      'Set the observation parameters to analyze the full Starlink catalog.',
                    )}
              </p>
            </div>
            <div class="result-total">
              <strong>{analysis.busy ? `${analysis.progress}%` : (analysis.report?.windows.length ?? '—')}</strong>
              <span>
                {analysis.busy
                  ? language.t('正在传播', 'propagating')
                  : language.t('个几何窗口', 'visibility windows')}
              </span>
            </div>
          </div>
          {analysis.busy && (
            <div class="analysis-progress" role="status">
              <div style={{width: `${analysis.progress}%`}} />
              <span>
                {language.t(
                  `正在分析整个目录 ${analysis.progress}% · 可随时取消`,
                  `Analyzing catalog · ${analysis.progress}% · Cancel at any time`,
                )}
              </span>
            </div>
          )}
          {notice.value && (
            <div class="notice" role="status">
              <Check size={15} />
              {analysisMessage(notice.value, language.locale)}
              <button
                aria-label={language.t('关闭提示', 'Dismiss notification')}
                onClick={() => (notice.value = '')}
              >
                ×
              </button>
            </div>
          )}
          {analysis.report && (
            <section class="panel inference-panel">
              <div class="panel-heading">
                <div>
                  <h2>{language.t('计算证据与推断', 'Geometry and findings')}</h2>
                </div>
                <span class="badge blue">{language.t('规则推断', 'Rule-based analysis')}</span>
              </div>
              <div class="report-metrics">
                <div>
                  <strong>{analysis.report.usedSatellites.toLocaleString(language.locale)}</strong>
                  <span>{language.t('参与传播', 'Satellites propagated')}</span>
                </div>
                <div>
                  <strong>{analysis.report.maxVisible}</strong>
                  <span>{language.t('同时可见峰值', 'Peak visible count')}</span>
                </div>
                <div>
                  <strong>{analysis.report.geometryCoverage.toFixed(1)}%</strong>
                  <span>{language.t('GDOP ≤10 时段', 'Time with GDOP ≤ 10')}</span>
                </div>
                <div>
                  <strong>{analysis.report.excludedStale}</strong>
                  <span>{language.t('排除过期星历', 'Stale elements excluded')}</span>
                </div>
              </div>
              <div class="inference-compact">
                {reportInference(analysis.report, language.locale).map((line, i) => (
                  <p key={i}>
                    <span>0{i + 1}</span>
                    {line}
                  </p>
                ))}
              </div>
              <div
                class="geometry-strip"
                aria-label={language.t('多星几何时间序列', 'Satellite geometry over time')}
              >
                {analysis.report.geometry
                  .filter((_, i, geometry) => i % Math.max(1, Math.ceil(geometry.length / 90)) === 0)
                  .map((g) => (
                    <div
                      key={g.time}
                      title={`${formatTime(g.time, false, language.locale)} / ${language.t('可见', 'Visible')} ${g.visible} / GDOP ${g.gdop?.toFixed(2) ?? language.t('不可解', 'unavailable')}`}
                      style={{
                        height: `${12 + Math.min(60, g.visible * 2)}px`,
                        background:
                          g.gdop !== null && g.gdop <= 10 ? 'var(--instrument-primary)' : 'var(--palette-muted)',
                      }}
                    />
                  ))}
              </div>
              <div class="panel-caption">
                <span class="geometry-key">
                  <i />
                  GDOP ≤10
                </span>
                <span class="geometry-key geometry-key-muted">
                  <i />
                  {language.t('几何不足或较差', 'Weak or unresolved geometry')}
                </span>
                {language.t('柱高表示可见数量。', 'Bar height shows the visible satellite count.')}
              </div>
            </section>
          )}
          <section id="station-results" class="panel results-panel">
            <div class="panel-heading">
              <div>
                <h2>{language.t('Starlink 窗口结果', 'Starlink pass windows')}</h2>
              </div>
              <div class="result-actions">
                <button class="orbit-nav-button" disabled={!analysis.report} onClick={save}>
                  <Save size={14} />
                  {language.t('保存任务', 'Save task')}
                </button>
                <button class="orbit-nav-button" disabled={!analysis.report} onClick={() => exportResult('csv')}>
                  <Download size={14} />
                  CSV
                </button>
                <button class="orbit-nav-button" disabled={!analysis.report} onClick={() => exportResult('json')}>
                  JSON
                  <Download size={14} />
                </button>
              </div>
            </div>
            <div class="results-filter">
              <Search size={15} />
              <input
                aria-label={language.t('搜索 Starlink 或 NORAD', 'Search Starlink name or NORAD ID')}
                placeholder={language.t('搜索 Starlink 名称或 NORAD 编号', 'Search by satellite name or NORAD ID')}
                value={query.value}
                onInput={(e) => {
                  query.value = (e.currentTarget as HTMLInputElement).value;
                  page.value = 0;
                }}
              />
              <span>
                {filtered.value.length} {language.t('条结果', 'results')}
              </span>
            </div>
            <WindowTable
              windows={filtered.value.slice(page.value * 10, page.value * 10 + 10)}
              emptyMessage={
                analysis.busy
                  ? language.t('窗口计算中…', 'Computing pass windows…')
                  : !analysis.report
                    ? language.t(
                        '完成计算后，此处会列出卫星及其过境时段。',
                        'Run the analysis to see satellites and their pass windows.',
                      )
                    : query.value.trim()
                      ? language.t(
                          '没有匹配的窗口。试试其他卫星名称或 NORAD 编号。',
                          'No matches. Try another satellite name or NORAD ID.',
                        )
                      : undefined
              }
            />
            <div class="pagination">
              <span>
                {language.t(
                  `采样 ${analysis.report?.stepSeconds ?? form.value.step} 秒 · * 为截断窗口 · 多普勒为峰值时刻`,
                  `Sample interval ${analysis.report?.stepSeconds ?? form.value.step} s · * Clipped window · Doppler at peak elevation`,
                )}
              </span>
              <div>
                <button
                  class="orbit-nav-button icon-button"
                  aria-label={language.t('上一页', 'Previous page')}
                  disabled={!page.value}
                  onClick={() => (page.value = page.value - 1)}
                >
                  <ChevronLeft size={16} />
                </button>
                <span>
                  {page.value + 1} / {pages.value}
                </span>
                <button
                  class="orbit-nav-button icon-button"
                  aria-label={language.t('下一页', 'Next page')}
                  disabled={page.value + 1 >= pages.value}
                  onClick={() => (page.value = page.value + 1)}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </section>
          <section id="station-tasks" class="panel saved-panel">
            <div class="panel-heading">
              <div>
                <FolderOpen size={17} />
                <h2>{language.t('本地任务参数', 'Saved task settings')}</h2>
                <span class="badge subtle">{tasks.value.length} /20</span>
              </div>
            </div>
            {!tasks.value.length ? (
              <div class="saved-empty">
                {language.t(
                  '完成分析后可保存参数。再次打开任务会使用当前目录重新计算。',
                  'Save your settings after running an analysis. Reopening a task runs it against the current catalog.',
                )}
              </div>
            ) : (
              <div class="saved-list">
                {tasks.value.map((task) => (
                  <div class="saved-task" key={task.id}>
                    <button
                      disabled={analysis.busy}
                      onClick={() => {
                        locationApplied.value = true;
                        form.value = task.settings;
                        analyze(task.settings);
                      }}
                    >
                      <FolderOpen size={15} />
                      <span>
                        {taskTitle(task)}
                        <small>
                          {language.t('Starlink · 原目录', 'Starlink · Original catalog')} {task.catalogId}
                        </small>
                      </span>
                      <ArrowRight size={14} />
                    </button>
                    <button
                      class="orbit-nav-button icon-button"
                      aria-label={language.t(`删除任务 ${taskTitle(task)}`, `Delete task ${taskTitle(task)}`)}
                      onClick={() => persist(tasks.value.filter((s) => s.id !== task.id))}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
          <p class="model-disclaimer">
            {language.t(
              '本报告使用真实轨道根数进行几何预测。没有实测信号、卫星钟差或接收机观测，不能据此给出实际定位精度。GDOP 仅适用等权伪距与公共钟差假设。完整时间序列、参数与数据来源可通过 JSON 导出。',
              'This report predicts geometry from orbital elements. Estimating positioning accuracy also requires measured signals, satellite clock offsets and receiver observations. GDOP assumes equal pseudorange weights and a common clock offset. Export JSON for the full time series, parameters and source.',
            )}
          </p>
        </div>
      </div>
    );
  },
  {name: 'Analysis'},
);
