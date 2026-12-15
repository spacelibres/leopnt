import {defineComponent, onMounted, onUnmounted, ref} from 'vue';
import { ArrowDownRight, ArrowUpRight, Braces, Check, CircleAlert, Clipboard, Code2, ExternalLink, Play, Radio, Terminal } from '@lucide/vue';
import { useLanguage, type Translate } from '@/lib/i18n';
import { analysisMessage } from '@/lib/analysis-copy';
import { CatalogNotice, useCatalog } from './catalog-provider';
import { useIpLocation } from '@/hooks/use-ip-location';
import { Applications } from './applications';
import './orbit-docs.css';

export const Technology = defineComponent(() => () => <Applications />, {name: 'Technology'});

const sections = [
  { id: 'quickstart', name: '运行与数据', englishName: 'Setup and data' },
  { id: 'endpoints', name: 'Starlink API', englishName: 'Starlink API' },
  { id: 'parameters', name: '计算参数', englishName: 'Parameters' },
  { id: 'response', name: '返回与推断', englishName: 'Response fields' },
  { id: 'limitations', name: '模型与限制', englishName: 'Model and limitations' },
];

const setupCommands = (t: Translate) => [
  'npm ci', 'npm run dev', '',
  t("# 服务会自动同步；也可手动立即更新，两次下载至少间隔两小时", "# The service syncs automatically. To update immediately, allow two hours between downloads."), 'npm run catalog:sync', '',
  t("# 或导入本地 TLE / OMM CSV / OMM JSON", "# Or import a local TLE, OMM CSV, or OMM JSON file."), 'npm run catalog:import -- "C:\\data\\starlink.tle"', '',
  t("# 同步或导入后重启服务。生产构建使用", "# Restart after a sync or import. For a production build, run:"), 'npm run build', 'npm start',
].join('\n');

const formulas = [
  'TEME state = SGP4(elements, UTC)',
  'ECEF velocity = R(TEME velocity) − ω × ECEF position',
  'range rate = dot(satellite − observer, ECEF velocity) / range',
  'predicted Doppler = −frequency × range rate / c',
  'Hᵢ = [line-of-sight x, y, z, 1]', 'Q = inverse(HᵀH)',
  'PDOP = sqrt(Qxx + Qyy + Qzz)', 'GDOP = sqrt(Qxx + Qyy + Qzz + Qtt)',
].join('\n');

const parameterRows = (t: Translate) => [
  ['lat / lon', t("由 IP 定位填入", "Filled from IP geolocation"), t("WGS84 纬度 ±90°，经度 ±180°；省略时按请求 IP 定位", "WGS84 latitude ±90°, longitude ±180°. When omitted, the request IP is located automatically.")],
  ['height', '0', t("椭球高，−500 至 10,000 米", "Ellipsoidal height, −500 to 10,000 m")],
  ['start', t("请求时刻", "Request time"), t("带时区的 ISO 时间，可使用 UTC 的 Z 后缀", "ISO timestamp with a time zone. Use Z for UTC.")],
  ['minutes', '60', t("分析时长，1 至 1,440 分钟", "Analysis duration, 1 to 1,440 minutes")],
  ['minElevation', '10', t("最低仰角，0° 至 90°", "Minimum elevation angle, 0° to 90°")],
  ['frequencyGHz', '12', t("几何多普勒使用的载频，大于 0 且不超过 100 GHz", "Carrier frequency for Doppler prediction, above 0 and up to 100 GHz")],
  ['stepSeconds', '60', t("采样间隔可选 5、10、30、60 或 120 秒", "Sampling interval in seconds. Choose 5, 10, 30, 60, or 120.")],
  ['constellation', 'Starlink', t("星座固定为 Starlink，此参数可省略", "Optional. The constellation is always Starlink.")],
];

const responseFields = (t: Translate) => [
  ['catalog', t("星历来源、获取时间、格式、历元范围、目录指纹与源警告。", "Data source, retrieval time, format, epoch range, catalog fingerprint, and source warnings.")],
  ['start / end / peakTime', t("以 Unix 毫秒表示的起始、结束和峰值时刻。", "Start, end, and peak times in Unix milliseconds.")],
  ['windows', t("卫星名称、NORAD 编号、可见窗口起止、最高仰角，以及该时刻的斜距和预测多普勒。", "Satellite name and NORAD ID, visibility window boundaries, peak elevation, and the slant range and predicted Doppler shift at peak elevation.")],
  ['clippedStart / clippedEnd', t("指示窗口是否被分析区间截断，便于区分完整过境与部分过境。", "Indicates whether the analysis interval cuts off the beginning or end of a pass.")],
  ['geometry', t("每个采样时刻的可见卫星数、GDOP 与 PDOP。可见卫星不足 4 颗或几何矩阵秩不足时，DOP 为 null。", "Visible satellite count, GDOP, and PDOP at each sample. DOP is null if fewer than four satellites are visible or the geometry matrix lacks full rank.")],
  ['geometryCoverage', t("GDOP ≤ 10 的时间占比（%），以左端采样值代表下一采样间隔。", "Percentage of time with GDOP ≤ 10. Each sample represents the interval that follows it.")],
  ['excludedStale / propagationFailed', t("排除的过期卫星数，以及至少有一个采样点传播失败的卫星数。", "Counts of satellites excluded for stale elements and satellites with at least one failed propagation sample.")],
  ['inference', t("按卫星数、窗口、几何占比和数据质量生成的规则推断。", "Rule-based interpretation of satellite counts, visibility windows, geometry coverage, and data quality.")],
];

const DocsNavigation = defineComponent(() => {
  const {t} = useLanguage();
  const current = ref(sections[0].id);
  let stopScrollSpy: (() => void) | undefined;
  onMounted(() => {
    const nodes = sections.map(({ id }) => document.getElementById(id));
    let tick = 0;
    function update() {
      tick = 0;
      const threshold = window.scrollY + Math.max(115, window.innerHeight * .24);
      const visible = nodes.filter(node => node && node.getBoundingClientRect().top + window.scrollY <= threshold);
      const nearEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      const active = nearEnd ? sections.at(-1)?.id : visible.at(-1)?.id;
      current.value = active ?? sections[0].id;
    }
    function schedule() {
      if (!tick) tick = requestAnimationFrame(update);
    }
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    stopScrollSpy = () => {
      cancelAnimationFrame(tick);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  });
  onUnmounted(() => stopScrollSpy?.());
  return () => {
    return (
      <nav class="od-toc" aria-label={t("文档目录", "On this page")}>
        <h2>{t("文档目录", "On this page")}</h2>
        <div class="od-toc-buttons">
          {sections.map(({ id, name, englishName }) => (
            <a key={id} href={'#' + id} aria-current={current.value === id ? 'location' : undefined}>
              {t(name, englishName)}
            </a>
          ))}
        </div>
      </nav>
    );
  };
}, {name: 'DocsNavigation'});
const CopyButton = defineComponent((props: {value: () => string; label: string}) => {
  const {t} = useLanguage();
  const message = ref<'copied' | 'failed' | ''>('');
  let timer: ReturnType<typeof setTimeout> | undefined;
  onUnmounted(() => clearTimeout(timer));
  async function copy() {
    clearTimeout(timer);
    try {
      await navigator.clipboard.writeText(props.value());
      message.value = 'copied';
    } catch {
      message.value = 'failed';
    }
    timer = setTimeout(() => message.value = '', 2200);
  }
  return () => {
    return <button class="orbit-nav-button od-copy" type="button" onClick={copy}>{message.value === 'copied' ? <Check size={14} /> : <Clipboard size={14} />}<span aria-live="polite">{message.value === 'copied' ? t('已复制', 'Copied') : message.value === 'failed' ? t('请手动复制', 'Copy manually') : props.label}</span></button>;
  };
}, {name: 'CopyButton', props: ['value', 'label']});
const ApiExample = defineComponent((props: {epoch?: string}) => {
  const language = useLanguage();
  const geo = useIpLocation();
  const response = ref('');
  const result = ref({code: 0, count: 0, seconds: ''});
  const failure = ref({code: 0, message: '', timeout: false});
  const state = ref<'idle' | 'busy' | 'done' | 'error'>('idle');
  let request: AbortController | null = null;
  onUnmounted(() => request?.abort());
  return () => {
    const {epoch} = props;
    const {locale, t} = language;
    const {location, loading: locating} = geo;
    const coordinates = location ? `lat=${location.latitude}&lon=${location.longitude}` : 'lat=YOUR_LAT&lon=YOUR_LON';
    const path = `/api/starlink/opportunities?${coordinates}&minutes=15&minElevation=10&frequencyGHz=12&stepSeconds=60`
      + (epoch ? '&start=' + encodeURIComponent(epoch) : '');
    const place = location
      ? [location.city, location.region, location.country].filter(Boolean).join(' · ') || t('当前网络位置', 'Current network location')
      : locating ? t('正在通过 IP 地址定位', 'Locating from your IP address') : t('IP 定位不可用', 'IP location unavailable');
    let status = t('等待请求', 'Ready to run');
    if (state.value === 'busy') status = t('正在计算过境窗口…', 'Computing pass windows…');
    if (state.value === 'done') status = 'HTTP ' + result.value.code + ' · ' + result.value.count + t(' 个窗口', result.value.count === 1 ? ' window' : ' windows') + ' · ' + result.value.seconds + t(' 秒', ' s');
    if (state.value === 'error') {
      const detail = analysisMessage(failure.value.message, locale);
      let message = detail || t('本地服务未响应，请重试。', 'The local service did not respond. Try again.');
      if (locale !== 'zh' && /[\u3400-\u9fff]/.test(detail)) {
        message = failure.value.code === 429 ? 'Another analysis is running. Try again shortly.' : 'The local service could not complete the request.';
      }
      status = failure.value.timeout ? t('请求超时，请重试。', 'Request timed out. Try again.') : (failure.value.code ? 'HTTP ' + failure.value.code + ' · ' : '') + message;
    }

    async function run() {
      if (request) return;
      const controller = new AbortController();
      request = controller;
      const timeout = setTimeout(() => controller.abort('timeout'), 125000);
      state.value = 'busy';
      response.value = '';
      const started = performance.now();
      let httpError = 0;
      try {
        const reply = await fetch(path, { signal: controller.signal });
        const data = await reply.json();
        if (!reply.ok) {
          httpError = reply.status;
          throw new Error(data.error || '');
        }
        response.value = JSON.stringify({ ...data, windows: data.windows.slice(0, 3), geometry: data.geometry.slice(0, 3) }, null, 2);
        result.value = {code: reply.status, count: data.windows.length, seconds: ((performance.now() - started) / 1000).toFixed(2)};
        state.value = 'done';
      } catch (error) {
        if (controller.signal.aborted && controller.signal.reason !== 'timeout') return;
        state.value = 'error';
        failure.value = {code: httpError, message: error instanceof Error ? error.message : '', timeout: controller.signal.aborted};
      } finally {
        clearTimeout(timeout);
        request = null;
      }
    }

    return <div class="od-example">
      <div class="od-terminal">
        <div class="od-terminal-head"><span><Code2 size={15} />{t("请求示例", "Example request")}</span><CopyButton label={t("复制 curl", "Copy curl")} value={() => 'curl "' + window.location.origin + path + '"'} /></div>
        <pre class="od-url">GET {path}</pre>
      </div>
      <div class="od-run"><p>{place} · {t('15 分钟', '15 min')} · {epoch ? t('从本地星历最新历元开始', 'From the latest local epoch') : t('从请求时刻开始', 'From the time of the request')}</p>
        <button class="orbit-nav-button od-run-button" type="button" disabled={state.value === 'busy' || !location} onClick={run}><Play size={14} />{state.value === 'busy' ? t("计算中…", "Computing…") : t("运行本地请求", "Run local request")}</button>
      </div>
      <div class="od-terminal od-reply" data-status={state.value}>
        <div class="od-terminal-head"><span><Braces size={15} />{t("JSON 响应", "JSON response")}</span><span class="od-result" role="status">{status}</span></div>
        {state.value === 'done' && <><p>{t("窗口和几何采样各预览前 3 条，API 返回完整结果。", "This preview shows the first three windows and geometry samples. The API returns the full result.")}</p><pre tabindex={0} aria-label={t("JSON 响应预览", "JSON response preview")}>{response.value}</pre></>}
      </div>
    </div>;
  };
}, {name: 'ApiExample', props: ['epoch']});
export const Documentation = defineComponent(() => {
  const {t} = useLanguage();
  const source = useCatalog();
  return () => {
    const commands = setupCommands(t);
    const {catalog, loading} = source;
    return <div class="page od-page">
      <header class="od-mast">
        <div>
          <h1><span lang="en">Starlink</span> {t("开发者文档", "Developer Documentation")}</h1><p>{t("读取轨道根数，计算指定地面站的可见窗口与几何条件。", "Read orbital elements and compute visibility windows and satellite geometry for a ground station.")}</p>
          <a class="orbit-nav-button od-mast-action" href="#endpoints">{t("试用本地 API", "Try the local API")} <ArrowDownRight size={15} /></a>
        </div>
        <div class="od-catalog"><span>{t("本地星历目录", "Local orbit catalog")}</span>
          <strong>{catalog ? catalog.count.toLocaleString('en-US') : '—'} <small>{t("颗", "satellites")}</small></strong>
          <span>{catalog ? catalog.format : loading ? t("正在读取目录", "Loading catalog") : t("目录不可用", "Catalog unavailable")}</span>
        </div>
      </header>
      <CatalogNotice />
      <div class="od-layout"><DocsNavigation /><div class="od-content">
        <section id="quickstart" tabindex={-1} aria-labelledby="od-source">
          <h2 id="od-source">{t("接入真实 Starlink 星历", "Load Starlink orbital elements")}</h2>
          <p>{t("本地服务读取 CelesTrak GP 的 OMM 轨道根数，保留六位 NORAD 编号。服务启动后会自动检查并按两小时最短间隔同步；页面与 API 请求只读取本地缓存，不会在请求过程中触发下载。", "The local service reads CelesTrak GP orbital elements in OMM format and retains six-digit NORAD IDs. After startup it checks for updates automatically and syncs no more often than every two hours. Pages and API requests only read the local cache and never trigger a download during a request.")}</p>
          <div class="od-terminal"><div class="od-terminal-head"><span><Terminal size={15} />PowerShell</span><CopyButton label={t("复制命令", "Copy commands")} value={() => commands} /></div><pre tabindex={0}>{commands}</pre></div>
          <h3>{t("数据来源与同步", "Data sources and updates")}</h3>
          <p>{t("主源使用 CelesTrak GP CSV，后台同步遵守两小时最短间隔。主源失败时可读取 findstarlink 的 CelesTrak SupGP 镜像。接口与导出保留实际来源和覆盖范围，星历过期会影响可分析的时段。", "CelesTrak GP CSV is the primary source, and background sync respects the two-hour minimum interval. If the primary source fails, the service can read the findstarlink mirror of CelesTrak SupGP. API responses and exports retain the source and coverage. The age of the elements limits the period available for analysis.")}</p>
          <p>{t('运行环境为 Node.js 22.19 及以上，推荐 Node.js 24。服务读取 ', 'Use Node.js 22.19 or later. Node.js 24 is recommended. The service reads ')}<code>.env.local</code>{t('，可用 ', '. Set ')}<code>STARLINK_HTTP_PROXY</code>{t(' 指定 HTTP CONNECT 代理，或用 ', ' to specify an HTTP CONNECT proxy, or set ')}<code>STARLINK_SOURCE=mirror</code>{t(' 仅使用镜像；IP 定位可单独设置 ', ' to use only the mirror. Set ')}<code>GEO_HTTP_PROXY</code>{t('。数据导入通过本地 CLI 完成，公共 HTTP 接口只读。', ' separately for IP geolocation. Import data through the local CLI. The public HTTP endpoints are read-only.')}</p>
          <div class="od-links">{[[t("CelesTrak 使用政策", "CelesTrak usage policy"),'https://celestrak.org/usage-policy.php'],[t("镜像说明", "Mirror documentation"),'https://github.com/findstarlink/data'],[t("SGP4 库", "SGP4 library"),'https://github.com/shashwatak/satellite-js']].map(([name, href]) => <a key={href} class="orbit-nav-button" href={href} target="_blank" rel="noreferrer">{name}<ExternalLink size={13} /></a>)}</div>
        </section>
        <section id="endpoints" tabindex={-1} aria-labelledby="od-api">
          <h2 id="od-api">{t("Starlink 专用接口", "Starlink endpoints")}</h2>
          <div class="od-endpoint"><span>GET</span><code>/api/starlink/catalog</code><a class="orbit-nav-button" href="/api/starlink/catalog" target="_blank" rel="noreferrer" aria-label={t("打开 Starlink 星历接口", "Open the Starlink catalog endpoint")}><ArrowUpRight size={16} /></a></div>
          <p>{t("获取全量星历目录与元数据，包含源地址、获取时间、格式、历元范围、目录指纹和源警告。无目录时返回 HTTP 503。", "Returns the full catalog with its source URL, retrieval time, format, epoch range, fingerprint, and source warnings. Returns HTTP 503 if no catalog is available.")}</p>
          <div class="od-endpoint"><span>GET</span><code>/api/geo</code></div>
          <p>{t("按访问请求的 IP 返回当前经纬度、城市和时区。私网或本机访问时使用服务器公网地址；定位服务不可用时返回 502。网页默认用它填入观测站坐标。", "Returns latitude, longitude, city and timezone for the requesting IP. Private or loopback requests use the server's public address. Returns 502 if all location providers fail. The web tools use it to fill the station coordinates.")}</p>
          <div class="od-endpoint"><span>GET</span><code>/api/starlink/opportunities</code></div>
          <p>{t('按站点和时间段计算过境窗口与逐时刻几何数据，使用与浏览器 Worker 相同的 SGP4 模型。无效参数返回 400，服务正忙返回 429，无目录返回 503。旧版 ', 'Computes pass windows and geometry samples for the specified station and period using the same SGP4 model as the browser worker. Invalid parameters return 400, a busy service returns 429, and a missing catalog returns 503. The legacy ')}<code>/api/demo/*</code>{t(' 返回 410。', ' endpoints return 410.')}</p>
          <ApiExample epoch={catalog?.latestEpoch} />
        </section>
        <section id="parameters" tabindex={-1} aria-labelledby="od-parameters">
          <h2 id="od-parameters">{t("计算参数", "Analysis parameters")}</h2>
          <div class="od-table"><table><thead><tr><th>{t("参数", "Parameter")}</th><th>{t("默认值", "Default")}</th><th>{t("范围与含义", "Range and meaning")}</th></tr></thead><tbody>{parameterRows(t).map(([key, value, notes]) => <tr key={key}><th scope="row"><code>{key}</code></th><td>{value}</td><td>{notes}</td></tr>)}</tbody></table></div>
          <p>{t('单次最多进行 1,200 万次 SGP4 传播。延长分析时段时可增大采样步长，始终保留全量目录。星历与分析起止任一时刻相差超过 72 小时，该卫星会计入 ', 'A request supports up to 12 million SGP4 propagations. Increase the sampling interval for longer runs to keep the full catalog. If the orbital epoch is more than 72 hours from either end of the interval, the satellite counts toward ')}<code>excludedStale</code>{t('。', '.')}</p>
        </section>
        <section id="response" tabindex={-1} aria-labelledby="od-response">
          <h2 id="od-response">{t("返回字段与可追踪推断", "Response fields and interpretation")}</h2>
          <dl class="od-fields">{responseFields(t).map(([key, explanation]) => <div key={key}><dt><code>{key}</code></dt><dd>{explanation}</dd></div>)}</dl>
        </section>
        <section id="limitations" tabindex={-1} aria-labelledby="od-model">
          <h2 id="od-model">{t("计算公式与解释边界", "Formulas and model limits")}</h2>
          <div class="od-terminal"><div class="od-terminal-head"><span><Radio size={15} />{t("轨道几何模型", "Orbital geometry model")}</span></div><pre tabindex={0}>{formulas}</pre></div>
          <p>{t("观测站在 WGS84 地固坐标系内静止，站高输入为椭球高。模型忽略信号传播时延迭代、大气、地形遮挡和精密地球定向参数。窗口边界精度受采样步长限制，短窗口可能漏检。", "The station is fixed in the WGS84 Earth-fixed frame. Enter its height above the ellipsoid. The model omits signal travel-time iteration, atmospheric effects, terrain masking, and precise Earth orientation parameters. The sampling interval limits window boundary accuracy and can hide short passes.")}</p>
          <div class="od-note"><CircleAlert size={18} /><p>{t("实际机会导航需要接收机多普勒或时间测量、独立卫星钟差与信号模型。本站的 DOP 描述伪距几何条件，单凭轨道根数无法推算真实用户位置、多普勒定位精度、授时精度或服务可用性。", "Navigation using signals of opportunity requires receiver Doppler or timing measurements, independent satellite clock corrections, and signal models. DOP describes pseudorange geometry. Orbital elements alone cannot establish a user’s actual position, Doppler positioning accuracy, timing accuracy, or service availability.")}</p></div>
          <p>{t("地理数据来自 world-atlas / Natural Earth，视觉标志来自 spacelibre VI。本站不代表 SpaceX 或 Starlink 官方服务。", "Geographic data comes from world-atlas and Natural Earth. Visual identity by spacelibre VI. This site is independent of SpaceX and Starlink.")}</p>
        </section>
      </div></div>
    </div>;
  };
}, {name: 'Documentation'});
