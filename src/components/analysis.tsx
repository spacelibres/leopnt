'use client';
import {useLanguage} from '@/lib/i18n';
import {analysisMessage, reportInference, stationName} from '@/lib/analysis-copy';
import {useEffect, useRef, useState} from 'react';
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
} from 'lucide-react';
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
export function Analysis() {
  const {locale, t} = useLanguage();
  const {catalog} = useCatalog(),
    {report, busy, progress, error: workerError, run, cancel} = useAnalysis();
  const {location, loading: locating, error: locationError, refresh: relocate} = useIpLocation();
  const locationApplied = useRef(false);
  const place = location
    ? [location.city, location.region, location.country].filter(Boolean).join(' · ') || t('当前网络位置', 'Current network location')
    : '';
  const [form, setForm] = useState<Form>(initial),
    [submitted, setSubmitted] = useState<Form>(initial),
    [resultCatalog, setResultCatalog] = useState<Omit<CatalogPayload, 'records'> | null>(null),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [tasks, setTasks] = useState<SavedTask[]>([]),
    [page, setPage] = useState(0),
    [query, setQuery] = useState('');
  useEffect(() => {
    try {
      const data = JSON.parse(localStorage.getItem('leopnt-starlink-tasks-v1') || '[]');
      if (Array.isArray(data))
        setTasks(
          data
            .filter(
              (t) =>
                t &&
                typeof t.id === 'string' &&
                typeof t.name === 'string' &&
                t.settings &&
                typeof t.settings.lat === 'string' &&
                typeof t.settings.start === 'string',
            )
            .slice(0, 20),
        );
    } catch {
      setNotice('本地任务记录无法读取，可重新保存。');
    }
  }, []);
  const update = (k: keyof Form, v: string) => {
    if (k === 'lat' || k === 'lon') locationApplied.current = true;
    setForm((f) => ({...f, [k]: v}));
  };
  useEffect(() => {
    if (!location || locationApplied.current) return;
    locationApplied.current = true;
    setForm((current) => ({
      ...current,
      city: location.city || location.region || t('当前网络位置', 'Current network location'),
      lat: String(location.latitude),
      lon: String(location.longitude),
    }));
  }, [location, t]);

  const snapshotTime = catalog ? Date.parse(catalog.latestEpoch) : null;
  const snapshotStart =
    snapshotTime !== null && Math.abs(Date.now() - snapshotTime) > MAX_AGE_HOURS * 3600000
      ? localDateInput(snapshotTime)
      : null;
  useEffect(() => {
    if (!catalog) return;
    setForm((f) => (f.start ? f : {...f, start: snapshotStart || localDateInput(Date.now())}));
  }, [catalog, snapshotStart]);
  const analyze = (settings: Form) => {
    try {
      if (!catalog) throw new Error('请先载入真实 Starlink 星历。');
      if (
        ['lat', 'lon', 'height', 'hours', 'angle', 'frequency', 'step'].some((k) => !settings[k as keyof Form].trim())
      )
        throw new Error('请填写完整的计算参数。');
      const parsed = toSettings(settings);
      validateAnalysis(parsed, catalog.records.length);
      const {records, ...metadata} = catalog;
      setResultCatalog(metadata);
      setSubmitted({...settings});
      setPage(0);
      setQuery('');
      setError('');
      setNotice('');
      run(records, parsed);
    } catch (e) {
      setError(e instanceof Error ? e.message : '参数无效');
    }
  };
  const persist = (next: SavedTask[]) => {
    try {
      localStorage.setItem('leopnt-starlink-tasks-v1', JSON.stringify(next));
      setTasks(next);
      return true;
    } catch {
      setError('浏览器未允许本地保存。');
      return false;
    }
  };
  const save = () => {
    if (!report || !resultCatalog) return;
    const task = {
      id: crypto.randomUUID(),
      name: `${submitted.city || `${submitted.lat}, ${submitted.lon}`} · ${submitted.start.replace('T', ' ')}`,
      settings: submitted,
      catalogId: resultCatalog.id,
    };
    if (persist([task, ...tasks].slice(0, 20))) setNotice('任务参数已保存，重新打开时会使用当时可用的最新目录计算。');
  };
  const taskTitle = (task: SavedTask) => {
    const date = task.settings.start.replace('T', ' ');
    return task.name === `${task.settings.city} · ${date}`
      ? `${task.settings.city ? stationName(task.settings.city, locale) : `${task.settings.lat}, ${task.settings.lon}`} · ${date}`
      : task.name;
  };
  const exportResult = (type: 'csv' | 'json') => {
    if (!report || !resultCatalog) return;
    if (type === 'json')
      downloadFile(
        JSON.stringify(
          {
            catalog: {
              ...resultCatalog,
              warning: resultCatalog.warning ? analysisMessage(resultCatalog.warning, locale) : resultCatalog.warning,
            },
            timeZone: 'Asia/Shanghai',
            ...report,
            inference: reportInference(report, locale),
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
        start: formatTime(w.start, true, locale),
        end: formatTime(w.end, true, locale),
        duration: w.duration,
        elevation: w.maxElevation,
        range: w.rangeKm,
        doppler: w.dopplerHz,
        clippedStart: w.clippedStart,
        clippedEnd: w.clippedEnd,
        catalog: resultCatalog.id,
        source: resultCatalog.source,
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
            t('Starlink 名称', 'Starlink name'),
            'NORAD',
            t('开始 CST', 'Start UTC+8'),
            t('结束 CST', 'End UTC+8'),
            t('持续秒数', 'Duration (s)'),
            t('峰值仰角°', 'Peak elevation (deg)'),
            t('峰值斜距 km', 'Range at peak (km)'),
            t('峰值几何多普勒 Hz', 'Geometric Doppler at peak (Hz)'),
            t('截断于起点', 'Clipped at start'),
            t('截断于终点', 'Clipped at end'),
            t('目录指纹', 'Catalog fingerprint'),
            t('数据源', 'Data source'),
            t('载频 GHz', 'Carrier frequency (GHz)'),
            t('采样秒数', 'Sampling interval (s)'),
            t('纬度', 'Latitude'),
            t('经度', 'Longitude'),
            t('站高 m', 'Station height (m)'),
          ],
        ),
        'LEOPNT-starlink-windows.csv',
        'text/csv;charset=utf-8',
      );
    }
    setNotice(`${type.toUpperCase()} 导出已开始，包含星历来源与计算参数。`);
  };
  const filtered = (report?.windows ?? []).filter((w) =>
      `${w.satellite} ${w.noradId}`.toLowerCase().includes(query.toLowerCase()),
    ),
    pages = Math.max(1, Math.ceil(filtered.length / 10));
  const skyMinutes = Number(form.hours) * 60;
  const skyMatchesReport =
    Boolean(report) &&
    !busy &&
    form.start === submitted.start &&
    form.hours === submitted.hours &&
    form.angle === submitted.angle &&
    form.step === submitted.step &&
    form.lat === submitted.lat &&
    form.lon === submitted.lon &&
    form.height === submitted.height;
  return (
    <div className="observation-page">
      <header className="observation-heading">
        <h1>{t('星链观测机会分析', 'Starlink pass analysis')}</h1>
        <nav aria-label={t('分析工作区', 'Analysis workspace')}>
          <a href="#station-settings" className="orbit-nav-button">
            <MapPin size={14} />
            {t('观测参数', 'Station settings')}
          </a>
          <a href="#station-results" className="orbit-nav-button">
            <ScanLine size={14} />
            {t('窗口结果', 'Pass windows')}
          </a>
          <a href="#station-tasks" className="orbit-nav-button">
            <FolderOpen size={14} />
            {t('本地任务', 'Saved tasks')}
          </a>
        </nav>
      </header>
      <div className="analysis-catalog-note">
        <CatalogNotice />
        {snapshotStart && (
          <button
            type="button"
            className="orbit-nav-button snapshot-time-button"
            disabled={form.start === snapshotStart}
            onClick={() => update('start', snapshotStart)}
          >
            <Clock3 size={14} />
            {form.start === snapshotStart
              ? t('已选星历时刻', 'Catalog epoch selected')
              : t('使用星历时刻', 'Use catalog epoch')}{' '}
            · {snapshotStart.replace('T', ' ')}
          </button>
        )}
      </div>
      <div className="station-layout">
        <ObservationSky
          records={catalog?.records}
          time={Date.parse(form.start + '+08:00')}
          angle={Number(form.angle)}
          minutes={Number.isFinite(skyMinutes) && skyMinutes > 0 ? skyMinutes : 60}
          windows={skyMatchesReport ? report?.windows : undefined}
          city={form.city ? stationName(form.city, locale) : locating ? t('正在定位', 'Locating') : t('当前位置', 'Current location')}
          lat={form.lat.trim() ? Number(form.lat) : NaN}
          lon={form.lon.trim() ? Number(form.lon) : NaN}
          height={form.height.trim() ? Number(form.height) : NaN}
        />
        <aside className="analysis-settings panel" id="station-settings">
          <div className="panel-heading">
            <div>
              <MapPin size={18} />
              <h2>{t('设置观测场景', 'Observation setup')}</h2>
            </div>
          </div>
          <form
            className="analysis-form"
            onSubmit={(e) => {
              e.preventDefault();
              analyze(form);
            }}
          >
            <div className="station-location">
              <div>
                <span><MapPin size={14} />{t('IP 地址定位', 'IP address location')}</span>
                <strong>{locating ? t('正在定位…', 'Locating…') : location ? place : t('定位不可用', 'Location unavailable')}</strong>
                {location && <small>{location.source === 'client-ip' ? t('来自当前访问 IP', 'From your visiting IP') : t('来自服务器网络', 'From the server network')}{location.ip ? ` · ${location.ip}` : ''}</small>}
              </div>
              <button type="button" className="orbit-nav-button" disabled={locating} onClick={() => { locationApplied.current = false; relocate(); }}>
                <MapPin size={14} />{locating ? t('定位中', 'Locating') : t('重新定位', 'Locate again')}
              </button>
            </div>
            {!locating && !location && <p className="error-message" role="alert">{locationError ? t('无法通过 IP 地址获取位置。请检查网络，或手动输入经纬度。', 'Unable to determine your location from your IP address. Check your connection or enter coordinates manually.') : t('无法通过 IP 地址获取位置。', 'Unable to determine your location from your IP address.')}</p>}
            <div className="field-pair">
              <label>
                {t('纬度 / °N', 'Latitude / °N')}
                <input
                  type="number"
                  step="any"
                  min="-90"
                  max="90"
                  required
                  value={form.lat}
                  onChange={(e) => {
                    update('lat', e.target.value);
                    update('city', customCity);
                  }}
                />
              </label>
              <label>
                {t('经度 / °E', 'Longitude / °E')}
                <input
                  type="number"
                  step="any"
                  min="-180"
                  max="180"
                  required
                  value={form.lon}
                  onChange={(e) => {
                    update('lon', e.target.value);
                    update('city', customCity);
                  }}
                />
              </label>
            </div>
            <label className="station-half-field">
              {t('站高 / m（WGS84 椭球高）', 'WGS84 ellipsoid height / m')}
              <input
                type="number"
                min="-500"
                max="10000"
                required
                value={form.height}
                onChange={(e) => update('height', e.target.value)}
              />
            </label>
            <label className="station-half-field">
              {t('分析时间跨度', 'Time span')}
              <select value={form.hours} onChange={(e) => update('hours', e.target.value)}>
                <option value="0.25">{t('未来 15 分钟', 'Next 15 minutes')}</option>
                <option value="1">{t('未来 1 小时', 'Next hour')}</option>
                <option value="3">{t('未来 3 小时', 'Next 3 hours')}</option>
                <option value="6">{t('未来 6 小时', 'Next 6 hours')}</option>
                <option value="12">{t('未来 12 小时', 'Next 12 hours')}</option>
                <option value="24">{t('未来 24 小时', 'Next 24 hours')}</option>
              </select>
            </label>
            <label>
              {t('开始时间 / UTC+8', 'Start time / UTC+8')}
              <input
                type="datetime-local"
                required
                value={form.start}
                onChange={(e) => update('start', e.target.value)}
              />
            </label>
            <label>
              {t('最低仰角', 'Minimum elevation')}
              <strong className="range-value">{form.angle}°</strong>
              <input
                type="range"
                min="0"
                max="90"
                step="5"
                value={form.angle}
                onChange={(e) => update('angle', e.target.value)}
              />
              <span className="range-labels">
                <span>{t('0° 地平线', '0° horizon')}</span>
                <span>{t('90° 天顶', '90° zenith')}</span>
              </span>
            </label>
            <details className="analysis-advanced">
              <summary>{t('传播与采样参数', 'Propagation and sampling')}</summary>
              <div>
                <label>
                  {t('预测多普勒载频 / GHz', 'Doppler carrier frequency / GHz')}
                  <input
                    type="number"
                    min="0.001"
                    max="100"
                    step="any"
                    required
                    value={form.frequency}
                    onChange={(e) => update('frequency', e.target.value)}
                  />
                </label>
                <label>
                  {t('采样步长', 'Sampling interval')}
                  <select value={form.step} onChange={(e) => update('step', e.target.value)}>
                    <option value="5">{t('5 秒', '5 s')}</option>
                    <option value="10">{t('10 秒', '10 s')}</option>
                    <option value="30">{t('30 秒', '30 s')}</option>
                    <option value="60">{t('60 秒', '60 s')}</option>
                    <option value="120">{t('120 秒', '120 s')}</option>
                  </select>
                </label>
                <label>
                  {t('分析星座', 'Constellation')}
                  <input value={t('Starlink 全量目录', 'Full Starlink catalog')} readOnly />
                </label>
              </div>
              <div className="form-note">
                {t('全量传播，不抽样卫星。', 'All catalog objects are propagated.')}
                <br />
                {t(
                  '±72 小时星历门限；过期星历明确排除。',
                  'Elements more than 72 hours from their epoch are excluded.',
                )}
                <br />
                {t(
                  '12 GHz 是可修改的研究假设，非信道分配声明。',
                  'The 12 GHz default is a configurable research assumption.',
                )}
              </div>
            </details>
            <button className="orbit-nav-button full-width" type="submit" disabled={!catalog || busy || !form.lat.trim() || !form.lon.trim()}>
              <ScanLine size={16} />
              {busy
                ? t(`计算中 ${progress}%`, `Calculating ${progress}%`)
                : t('计算 Starlink 机会', 'Calculate passes')}
              <ArrowRight size={15} />
            </button>
            {busy && (
              <button type="button" className="orbit-nav-button" onClick={cancel}>
                <Square size={13} />
                {t('取消计算', 'Cancel calculation')}
              </button>
            )}
            {(error || workerError) && (
              <p className="error-message" role="alert">
                {analysisMessage(error || workerError, locale)}
              </p>
            )}
          </form>
        </aside>
      </div>
      <div className="analysis-results">
        <div className="result-summary">
          <div>
            <h2>
              {report ? (submitted.city ? stationName(submitted.city, locale) : `${submitted.lat}, ${submitted.lon}`) : t('等待分析', 'Awaiting analysis')}
              <span className="muted"> / </span>
              {t('机会导航评估', 'Navigation assessment')}
            </h2>
            <p>
              <Clock3 size={13} />
              {report
                ? t(
                    `${formatTime(report.start, true, locale)} 起 · ${submitted.hours} 小时 · 仰角 ≥${submitted.angle}°`,
                    `${formatTime(report.start, true, locale)} UTC+8 · ${submitted.hours} h · Elevation ≥${submitted.angle}°`,
                  )
                : t(
                    '设定参数后，开始计算全量 Starlink 目录。',
                    'Set the observation parameters to analyze the full Starlink catalog.',
                  )}
            </p>
          </div>
          <div className="result-total">
            <strong>{busy ? `${progress}%` : (report?.windows.length ?? '—')}</strong>
            <span>{busy ? t('正在传播', 'propagating') : t('个几何窗口', 'visibility windows')}</span>
          </div>
        </div>
        {busy && (
          <div className="analysis-progress" role="status">
            <div style={{width: `${progress}%`}} />
            <span>
              {t(`正在分析整个目录 ${progress}% · 可随时取消`, `Analyzing catalog · ${progress}% · Cancel at any time`)}
            </span>
          </div>
        )}
        {notice && (
          <div className="notice" role="status">
            <Check size={15} />
            {analysisMessage(notice, locale)}
            <button aria-label={t('关闭提示', 'Dismiss notification')} onClick={() => setNotice('')}>
              ×
            </button>
          </div>
        )}
        {report && (
          <section className="panel inference-panel">
            <div className="panel-heading">
              <div>
                <h2>{t('计算证据与推断', 'Geometry and findings')}</h2>
              </div>
              <span className="badge blue">{t('规则推断', 'Rule-based analysis')}</span>
            </div>
            <div className="report-metrics">
              <div>
                <strong>{report.usedSatellites.toLocaleString(locale)}</strong>
                <span>{t('参与传播', 'Satellites propagated')}</span>
              </div>
              <div>
                <strong>{report.maxVisible}</strong>
                <span>{t('同时可见峰值', 'Peak visible count')}</span>
              </div>
              <div>
                <strong>{report.geometryCoverage.toFixed(1)}%</strong>
                <span>{t('GDOP ≤10 时段', 'Time with GDOP ≤ 10')}</span>
              </div>
              <div>
                <strong>{report.excludedStale}</strong>
                <span>{t('排除过期星历', 'Stale elements excluded')}</span>
              </div>
            </div>
            <div className="inference-compact">
              {reportInference(report, locale).map((line, i) => (
                <p key={i}>
                  <span>0{i + 1}</span>
                  {line}
                </p>
              ))}
            </div>
            <div className="geometry-strip" aria-label={t('多星几何时间序列', 'Satellite geometry over time')}>
              {report.geometry
                .filter((_, i) => i % Math.max(1, Math.ceil(report.geometry.length / 90)) === 0)
                .map((g) => (
                  <div
                    key={g.time}
                    title={`${formatTime(g.time, false, locale)} / ${t('可见', 'Visible')} ${g.visible} / GDOP ${g.gdop?.toFixed(2) ?? t('不可解', 'unavailable')}`}
                    style={{
                      height: `${12 + Math.min(60, g.visible * 2)}px`,
                      background:
                        g.gdop !== null && g.gdop <= 10 ? 'var(--instrument-primary)' : 'var(--palette-muted)',
                    }}
                  />
                ))}
            </div>
            <div className="panel-caption">
              <span className="geometry-key">
                <i />
                GDOP ≤10
              </span>
              <span className="geometry-key geometry-key-muted">
                <i />
                {t('几何不足或较差', 'Weak or unresolved geometry')}
              </span>
              {t('柱高表示可见数量。', 'Bar height shows the visible satellite count.')}
            </div>
          </section>
        )}
        <section id="station-results" className="panel results-panel">
          <div className="panel-heading">
            <div>
              <h2>{t('Starlink 窗口结果', 'Starlink pass windows')}</h2>
            </div>
            <div className="result-actions">
              <button className="orbit-nav-button" disabled={!report} onClick={save}>
                <Save size={14} />
                {t('保存任务', 'Save task')}
              </button>
              <button className="orbit-nav-button" disabled={!report} onClick={() => exportResult('csv')}>
                <Download size={14} />
                CSV
              </button>
              <button className="orbit-nav-button" disabled={!report} onClick={() => exportResult('json')}>
                JSON
                <Download size={14} />
              </button>
            </div>
          </div>
          <div className="results-filter">
            <Search size={15} />
            <input
              aria-label={t('搜索 Starlink 或 NORAD', 'Search Starlink name or NORAD ID')}
              placeholder={t('搜索 Starlink 名称或 NORAD 编号', 'Search by satellite name or NORAD ID')}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
            />
            <span>
              {filtered.length} {t('条结果', 'results')}
            </span>
          </div>
          <WindowTable
            windows={filtered.slice(page * 10, page * 10 + 10)}
            emptyMessage={
              busy
                ? t('窗口计算中…', 'Computing pass windows…')
                : !report
                  ? t(
                      '完成计算后，此处会列出卫星及其过境时段。',
                      'Run the analysis to see satellites and their pass windows.',
                    )
                  : query.trim()
                    ? t(
                        '没有匹配的窗口。试试其他卫星名称或 NORAD 编号。',
                        'No matches. Try another satellite name or NORAD ID.',
                      )
                    : undefined
            }
          />
          <div className="pagination">
            <span>
              {t(
                `采样 ${report?.stepSeconds ?? form.step} 秒 · * 为截断窗口 · 多普勒为峰值时刻`,
                `Sample interval ${report?.stepSeconds ?? form.step} s · * Clipped window · Doppler at peak elevation`,
              )}
            </span>
            <div>
              <button
                className="orbit-nav-button icon-button"
                aria-label={t('上一页', 'Previous page')}
                disabled={!page}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              <span>
                {page + 1} / {pages}
              </span>
              <button
                className="orbit-nav-button icon-button"
                aria-label={t('下一页', 'Next page')}
                disabled={page + 1 >= pages}
                onClick={() => setPage((p) => p + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </section>
        <section id="station-tasks" className="panel saved-panel">
          <div className="panel-heading">
            <div>
              <FolderOpen size={17} />
              <h2>{t('本地任务参数', 'Saved task settings')}</h2>
              <span className="badge subtle">{tasks.length} /20</span>
            </div>
          </div>
          {!tasks.length ? (
            <div className="saved-empty">
              {t(
                '完成分析后可保存参数。再次打开任务会使用当前目录重新计算。',
                'Save your settings after running an analysis. Reopening a task runs it against the current catalog.',
              )}
            </div>
          ) : (
            <div className="saved-list">
              {tasks.map((task) => (
                <div className="saved-task" key={task.id}>
                  <button
                    disabled={busy}
                    onClick={() => {
                      locationApplied.current = true;
                      setForm(task.settings);
                      analyze(task.settings);
                    }}
                  >
                    <FolderOpen size={15} />
                    <span>
                      {taskTitle(task)}
                      <small>
                        {t('Starlink · 原目录', 'Starlink · Original catalog')} {task.catalogId}
                      </small>
                    </span>
                    <ArrowRight size={14} />
                  </button>
                  <button
                    className="orbit-nav-button icon-button"
                    aria-label={t(`删除任务 ${taskTitle(task)}`, `Delete task ${taskTitle(task)}`)}
                    onClick={() => persist(tasks.filter((s) => s.id !== task.id))}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
        <p className="model-disclaimer">
          {t(
            '本报告使用真实轨道根数进行几何预测。没有实测信号、卫星钟差或接收机观测，不能据此给出实际定位精度。GDOP 仅适用等权伪距与公共钟差假设。完整时间序列、参数与数据来源可通过 JSON 导出。',
            'This report predicts geometry from orbital elements. Estimating positioning accuracy also requires measured signals, satellite clock offsets and receiver observations. GDOP assumes equal pseudorange weights and a common clock offset. Export JSON for the full time series, parameters and source.',
          )}
        </p>
      </div>
    </div>
  );
}
