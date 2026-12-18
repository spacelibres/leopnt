import {useLanguage} from '@/lib/i18n';
import {RouterLink} from 'vue-router';
import {defineComponent, shallowRef, computed, watch, onMounted, onBeforeUnmount} from 'vue';
import {ArrowUpRight, Radio} from '@lucide/vue';
import {MAX_AGE_HOURS, formatTime, isFresh, observe, type OrbitRecord, type Observer} from '@/lib/starlink';

type SkyPoint = {
  id: number;
  name: string;
  elevation: number;
  azimuth: number;
  x: number;
  y: number;
  trend: 'stable' | 'entering' | 'exiting';
};
type PassSample = {t: number; x: number; y: number; elevation: number};
type OrbitPass = {start: number; end: number; maxElevation: number; samples: PassSample[]};
type Props = Observer & {records: OrbitRecord[] | undefined; angle: number; city: string};
const rings = [0, 30, 60];
const bearings = Array.from({length: 12}, (_, i) => (i * Math.PI) / 6);
const radius = 125;
const sweepEnd = [radius * Math.sin(Math.PI / 6), -radius * Math.cos(Math.PI / 6)];
const sweepPath = `M 0 0 L 0 ${-radius} A ${radius} ${radius} 0 0 1 ${sweepEnd[0].toFixed(2)} ${sweepEnd[1].toFixed(2)} Z`;
const refreshMs = 45000;
const passHorizonMs = 6 * 3600000;
const passLookbackMs = 30 * 60000;

function skySample(record: OrbitRecord, time: number, station: Observer): PassSample | null {
  const state = observe(record, time, station);
  if (!state) return null;
  const distance = radius * (1 - state.elevation / 90);
  const az = (state.azimuth * Math.PI) / 180;
  return {t: time, elevation: state.elevation, x: distance * Math.sin(az), y: -distance * Math.cos(az)};
}

function toPath(samples: PassSample[]) {
  return samples
    .map((sample, index) => `${index ? 'L' : 'M'} ${sample.x.toFixed(2)} ${sample.y.toFixed(2)}`)
    .join(' ');
}

function splitSegments(samples: PassSample[], predicate: (sample: PassSample) => boolean) {
  const groups: PassSample[][] = [];
  let current: PassSample[] = [];
  for (const sample of samples) {
    if (predicate(sample)) current.push(sample);
    else {
      if (current.length > 1) groups.push(current);
      current = [];
    }
  }
  if (current.length > 1) groups.push(current);
  return groups;
}

function crossingTime(a: PassSample, b: PassSample, threshold: number) {
  const span = b.elevation - a.elevation;
  const ratio = span === 0 ? 0 : (threshold - a.elevation) / span;
  return a.t + Math.max(0, Math.min(1, ratio)) * (b.t - a.t);
}

function scanIntervals(record: OrbitRecord, start: number, end: number, minElevation: number, station: Observer) {
  const intervals: {start: number; end: number; maxElevation: number}[] = [];
  let opened: number | null = null,
    peak = 0,
    lastVisible = start;
  let previous: PassSample | null = null;
  for (let time = start; time <= end; time += 10000) {
    const sample = skySample(record, time, station);
    if (!sample) {
      previous = null;
      continue;
    }
    const visible = sample.elevation >= minElevation;
    if (visible) {
      if (opened === null)
        opened =
          previous && previous.elevation < minElevation ? crossingTime(previous, sample, minElevation) : time;
      peak = Math.max(peak, sample.elevation);
      lastVisible = time;
    } else if (opened !== null) {
      intervals.push({
        start: opened,
        end: previous && previous.elevation >= minElevation ? crossingTime(previous, sample, minElevation) : time,
        maxElevation: peak,
      });
      opened = null;
    }
    previous = sample;
  }
  if (opened !== null) intervals.push({start: opened, end: lastVisible, maxElevation: peak});
  return intervals;
}

function buildPasses(record: OrbitRecord, start: number, end: number, minElevation: number, station: Observer) {
  return scanIntervals(record, start, end, minElevation, station)
    .map((interval) => {
      const from = Math.max(start, interval.start - 180000),
        to = Math.min(end, interval.end + 180000);
      const samples: PassSample[] = [];
      for (let time = from; time <= to; time += 3000) {
        const sample = skySample(record, time, station);
        if (sample && sample.elevation >= 0) samples.push(sample);
      }
      samples.sort((a, b) => a.t - b.t);
      return {
        ...interval,
        samples: samples.filter((sample, index) => index === 0 || sample.t !== samples[index - 1].t),
      };
    })
    .sort((a, b) => a.start - b.start);
}

function durationLabel(ms: number, unitMin: string, unitSec: string) {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}${unitMin} ${total % 60}${unitSec}`;
}

export const ObservationSky = defineComponent(
  (props: Props) => {
    const language = useLanguage();
    const ready = computed(
      () =>
        Number.isFinite(props.lat) &&
        Math.abs(props.lat) <= 90 &&
        Number.isFinite(props.lon) &&
        Math.abs(props.lon) <= 180 &&
        Number.isFinite(props.height) &&
        props.height >= -500 &&
        props.height <= 10000,
    );
    const mountedAt = Date.now();
    const now = shallowRef(mountedAt);
    const candidates = shallowRef<Set<number> | null>(null);
    const points = shallowRef<SkyPoint[]>([]);
    const chosen = shallowRef<number | null>(null);
    const pickerSnapshot = shallowRef<SkyPoint[] | null>(null);
    const pickerPoints = computed(() => pickerSnapshot.value ?? points.value);
    const busy = shallowRef(false);
    const prevElevation = shallowRef<Map<number, number>>(new Map());

    const dataEpoch = computed(() => {
      let latest = 0;
      for (const record of props.records ?? []) {
        const epoch = Date.parse(record.epoch);
        if (epoch > latest) latest = epoch;
      }
      return latest;
    });
    const live = computed(
      () =>
        dataEpoch.value === 0 ||
        Math.abs(now.value - dataEpoch.value) <= MAX_AGE_HOURS * 3600000,
    );
    const clock = computed(() =>
      live.value ? now.value : dataEpoch.value + (now.value - mountedAt),
    );

    const recordMap = computed(() => {
      const map = new Map<number, OrbitRecord>();
      for (const record of props.records ?? []) map.set(record.noradId, record);
      return map;
    });

    let clockTimer = 0;
    onMounted(() => {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      clockTimer = window.setInterval(() => (now.value = Date.now()), reduced ? 1000 : 100);
    });
    onBeforeUnmount(() => window.clearInterval(clockTimer));

    watch(
      [() => props.lat, () => props.lon, () => props.height, () => props.angle],
      () => {
        chosen.value = null;
        pickerSnapshot.value = null;
        prevElevation.value = new Map();
      },
      {immediate: true, flush: 'post'},
    );

    watch(
      [() => props.records, ready, () => props.angle, () => props.lat, () => props.lon, () => props.height],
      (_value, _previous, onCleanup) => {
        const records = props.records;
        if (!records || !ready.value) {
          candidates.value = null;
          busy.value = false;
          return;
        }
        let cancelled = false,
          running = false,
          timer = 0;
        const station = {lat: props.lat, lon: props.lon, height: props.height};
        const threshold = Math.max(-5, props.angle - 15);
        candidates.value = null;
        busy.value = true;
        const run = () => {
          if (cancelled || running || document.visibilityState === 'hidden') return;
          running = true;
          const scanTime = clock.value;
          const found = new Set<number>();
          let cursor = 0;
          const batch = () => {
            if (cancelled) return;
            const end = Math.min(cursor + 360, records.length);
            for (; cursor < end; cursor++) {
              const record = records[cursor];
              if (!isFresh(record, scanTime)) continue;
              const state = observe(record, scanTime, station);
              if (state && state.elevation >= threshold) found.add(record.noradId);
            }
            if (cursor < records.length) timer = window.setTimeout(batch, 0);
            else {
              running = false;
              candidates.value = found;
              busy.value = false;
            }
          };
          batch();
        };
        run();
        const interval = window.setInterval(run, refreshMs);
        onCleanup(() => {
          cancelled = true;
          window.clearInterval(interval);
          window.clearTimeout(timer);
        });
      },
      {immediate: true, flush: 'post'},
    );

    watch(
      [
        () => props.records,
        ready,
        candidates,
        clock,
        () => props.angle,
        () => props.lat,
        () => props.lon,
        () => props.height,
        recordMap,
      ],
      () => {
        if (!props.records || !ready.value || !candidates.value) {
          points.value = [];
          return;
        }
        const station = {lat: props.lat, lon: props.lon, height: props.height};
        const evaluation = clock.value || Date.now();
        const previous = prevElevation.value;
        const nextElevation = new Map<number, number>();
        const visible: SkyPoint[] = [];
        for (const id of candidates.value) {
          const record = recordMap.value.get(id);
          if (!record || !isFresh(record, evaluation)) continue;
          const state = observe(record, evaluation, station);
          if (!state) continue;
          const prior = previous.get(id);
          const delta = prior === undefined ? 0 : state.elevation - prior;
          nextElevation.set(id, state.elevation);
          if (state.elevation < props.angle) continue;
          const trend: SkyPoint['trend'] =
            state.elevation <= props.angle + 4 && delta > 0.0008
              ? 'entering'
              : state.elevation <= props.angle + 4 && delta < -0.0008
                ? 'exiting'
                : 'stable';
          const distance = radius * (1 - state.elevation / 90);
          const az = (state.azimuth * Math.PI) / 180;
          visible.push({
            id: record.noradId,
            name: record.name,
            elevation: state.elevation,
            azimuth: state.azimuth,
            x: distance * Math.sin(az),
            y: -distance * Math.cos(az),
            trend,
          });
        }
        prevElevation.value = nextElevation;
        visible.sort((a, b) => b.elevation - a.elevation);
        points.value = visible;
      },
      {immediate: true, flush: 'post'},
    );

    const selectedRecord = computed(() => (chosen.value !== null ? recordMap.value.get(chosen.value) : undefined));
    const selectedPoint = computed(() =>
      chosen.value !== null ? points.value.find((point) => point.id === chosen.value) : undefined,
    );
    const passAnchor = computed(() => Math.floor(clock.value / refreshMs) * refreshMs);
    const passes = computed(() =>
      selectedRecord.value && ready.value
        ? buildPasses(
            selectedRecord.value,
            passAnchor.value - passLookbackMs,
            passAnchor.value + passHorizonMs,
            props.angle,
            {lat: props.lat, lon: props.lon, height: props.height},
          )
        : [],
    );
    const activePass = computed(() =>
      passes.value.find((pass) => clock.value >= pass.start && clock.value <= pass.end),
    );
    const nextPass = computed(() => passes.value.find((pass) => pass.start > clock.value));
    const currentPass = computed(() => activePass.value ?? nextPass.value);
    const entryPoint = computed(() =>
      currentPass.value
        ? skySample(selectedRecord.value!, currentPass.value.start, {
            lat: props.lat,
            lon: props.lon,
            height: props.height,
          })
        : null,
    );
    const exitPoint = computed(() =>
      currentPass.value
        ? skySample(selectedRecord.value!, currentPass.value.end, {
            lat: props.lat,
            lon: props.lon,
            height: props.height,
          })
        : null,
    );

    const countLabel = computed(() =>
      !props.records || !ready.value
        ? '—'
        : busy.value
          ? '…'
          : points.value.length.toLocaleString(language.locale),
    );
    const emptyLabel = computed(() =>
      !props.records
        ? language.t('等待本地星历', 'Waiting for the catalog')
        : !ready.value
          ? language.t('请检查观测位置', 'Check the station')
          : busy.value
            ? language.t('正在计算实时天区…', 'Computing the live sky…')
            : language.t('当前时刻暂无可见卫星', 'No visible satellites right now'),
    );
    const selectionLabel = computed(() =>
      selectedRecord.value ? `${selectedRecord.value.name} · NORAD ${selectedRecord.value.noradId}` : '—',
    );

    // Native menus (especially macOS Chrome) can dismiss when their options
    // change. Freeze their contents for the entire focus session, and cache the
    // VNode so the radar's 10 Hz updates cannot patch the active select either.
    const freezePicker = () => {
      if (pickerSnapshot.value === null) pickerSnapshot.value = points.value;
    };
    const picker = computed(() => (
      <select
        id="sky-object"
        disabled={!pickerPoints.value.length && !selectedRecord.value}
        value={chosen.value ?? ''}
        onPointerdown={freezePicker}
        onFocus={freezePicker}
        onBlur={() => (pickerSnapshot.value = null)}
        onChange={(event) => {
          const value = (event.currentTarget as HTMLSelectElement).value;
          chosen.value = value ? Number(value) : null;
        }}
      >
        <option value="" disabled>
          {pickerPoints.value.length ? language.t('选择一颗卫星', 'Select a satellite') : emptyLabel.value}
        </option>
        {chosen.value !== null && selectedRecord.value &&
          !pickerPoints.value.some(point => point.id === chosen.value) && (
            <option value={chosen.value}>
              {selectedRecord.value.name} · {language.t('当前不可见', 'outside sky')}
            </option>
          )}
        {pickerPoints.value.map(point => (
          <option key={point.id} value={point.id}>
            {point.name} · {point.elevation.toFixed(1)}°
          </option>
        ))}
      </select>
    ));

    return () => (
      <section class="sky-simulator instrument-surface" aria-labelledby="sky-title" aria-busy={busy.value}>
        <div class="sky-stage">
          <div class="sky-corner sky-corner-tl">
            <header class="sky-header">
              <h2 id="sky-title">{language.t(`${props.city}站天区`, `${props.city} sky plot`)}</h2>
              <p>
                {Number.isFinite(props.lat) && Number.isFinite(props.lon)
                  ? Math.abs(props.lat).toFixed(3) +
                    (props.lat < 0 ? '° S' : '° N') +
                    ' / ' +
                    Math.abs(props.lon).toFixed(3) +
                    (props.lon < 0 ? '° W' : '° E')
                  : language.t('待设置观测位置', 'Set station coordinates')}
              </p>
            </header>
          </div>
          <div class="sky-corner sky-corner-tr">
            <div class="sky-readout">
              <span class="sky-live">
                <i />
                {live.value ? language.t('实时', 'LIVE') : language.t('星历时刻', 'EPHEMERIS')}
              </span>
              <span class="sky-elevation">
                <Radio size={12} /> {language.t('仰角 ≥', 'Elevation ≥')} {props.angle}°
              </span>
              <strong>
                {countLabel.value}
                <small> {language.t('颗可见', 'visible')}</small>
              </strong>
              <time>
                {now.value > 0
                  ? formatTime(clock.value, true, language.locale) + language.t(' CST', ' UTC+8')
                  : language.t('正在同步…', 'Syncing…')}
              </time>
            </div>
          </div>
          <svg
            class="sky-projection"
            viewBox="-172 -157 344 314"
            role="img"
            onClick={() => (chosen.value = null)}
            aria-label={language.t(
              `${props.city}站卫星方位与仰角，图心为天顶，外圈为地平线`,
              `Satellite azimuth and elevation at ${props.city}. Zenith is at the center and the horizon is the outer ring.`,
            )}
          >
            <defs>
              <radialGradient id="sky-rim">
                <stop offset="0" stop-color="var(--palette-primary)" stop-opacity=".12" />
                <stop offset=".89" stop-color="var(--palette-primary)" stop-opacity=".04" />
                <stop offset="1" stop-color="var(--palette-secondary)" stop-opacity=".1" />
              </radialGradient>
              <linearGradient id="sky-sweep-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="var(--palette-primary)" stop-opacity=".24" />
                <stop offset="1" stop-color="var(--palette-primary)" stop-opacity="0" />
              </linearGradient>
            </defs>
            <circle r={radius} fill="url(#sky-rim)" />
            <g class="sky-radar" aria-hidden="true">
              <circle
                class="sky-radar-pulse"
                r={radius * 0.96}
                stroke="var(--palette-primary)"
                stroke-opacity=".16"
              />
              <circle
                class="sky-radar-pulse"
                r={radius * 0.96}
                stroke="var(--palette-primary)"
                stroke-opacity=".12"
                style={{animationDelay: '-2.8s'}}
              />
              <circle
                class="sky-scan-ring"
                r={radius * 0.82}
                stroke="var(--palette-primary)"
                stroke-opacity=".28"
              />
              <circle
                class="sky-scan-ring"
                r={radius * 0.58}
                stroke="var(--palette-primary)"
                stroke-opacity=".22"
                style={{animationDelay: '-2.4s'}}
              />
              <circle
                class="sky-scan-ring"
                r={radius * 0.32}
                stroke="var(--palette-primary)"
                stroke-opacity=".18"
                style={{animationDelay: '-4.8s'}}
              />
              <g class="sky-sweep">
                <circle r={radius} fill="none" stroke="none" />
                <path d={sweepPath} fill="url(#sky-sweep-fill)" />
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2={-radius}
                  stroke="var(--palette-accent)"
                  stroke-opacity=".5"
                  stroke-width=".7"
                />
              </g>
            </g>
            {bearings.map((b) => (
              <line
                key={b}
                x1="0"
                y1="0"
                x2={(radius * Math.sin(b)).toFixed(3)}
                y2={(radius * Math.cos(b)).toFixed(3)}
                stroke="var(--palette-muted)"
                stroke-opacity=".13"
                stroke-width=".6"
              />
            ))}
            {rings.map((el) => (
              <circle
                key={el}
                r={radius * (1 - el / 90)}
                fill="none"
                stroke="var(--palette-primary)"
                stroke-opacity={el === 0 ? 0.46 : 0.24}
                stroke-width=".7"
              />
            ))}
            <circle
              r={radius * (1 - props.angle / 90)}
              fill="none"
              stroke="var(--palette-accent)"
              stroke-opacity=".7"
              stroke-width=".8"
              stroke-dasharray="2 4"
            />
            <g fill="var(--palette-text)" font-size="9" font-family="Consolas, monospace" text-anchor="middle">
              <text y="-137">N</text>
              <text x="139" y="3">
                E
              </text>
              <text y="143">S</text>
              <text x="-139" y="3">
                W
              </text>
            </g>
            <g fill="var(--palette-muted)" font-size="6.5">
              <text x="4" y="-84">
                30°
              </text>
              <text x="4" y="-42">
                60°
              </text>
            </g>
            {passes.value.map((pass, index) => {
              if (pass === currentPass.value) return null;
              return (
                <g key={`pass-${index}`} class="sky-pass-ghost">
                  {splitSegments(pass.samples, (sample) => sample.elevation >= props.angle).map(
                    (group, groupIndex) => (
                      <path key={groupIndex} d={toPath(group)} />
                    ),
                  )}
                </g>
              );
            })}
            {currentPass.value && (
              <g class="sky-pass">
                {splitSegments(currentPass.value.samples, (sample) => sample.elevation >= props.angle).map(
                  (group, index) => (
                    <path key={`above-${index}`} class="sky-pass-line" d={toPath(group)} />
                  ),
                )}
                {splitSegments(
                  currentPass.value.samples,
                  (sample) => sample.elevation >= 0 && sample.elevation < props.angle,
                ).map((group, index) => (
                  <path key={`below-${index}`} class="sky-pass-lead" d={toPath(group)} />
                ))}
                {entryPoint.value && (
                  <g transform={`translate(${entryPoint.value.x.toFixed(2)},${entryPoint.value.y.toFixed(2)})`}>
                    <circle r="2.8" class="sky-pass-marker" />
                    <text x="5" y="-4" class="sky-pass-label">
                      {language.t('入', 'IN')}
                    </text>
                  </g>
                )}
                {exitPoint.value && (
                  <g transform={`translate(${exitPoint.value.x.toFixed(2)},${exitPoint.value.y.toFixed(2)})`}>
                    <circle r="2.8" class="sky-pass-marker" />
                    <text x="5" y="-4" class="sky-pass-label">
                      {language.t('出', 'OUT')}
                    </text>
                  </g>
                )}
              </g>
            )}
            {points.value.map((point) => {
              const active = point.id === chosen.value;
              const pointClass = [
                'sky-sat',
                active
                  ? 'is-active'
                  : point.trend === 'entering'
                    ? 'is-entering'
                    : point.trend === 'exiting'
                      ? 'is-exiting'
                      : '',
              ]
                .filter(Boolean)
                .join(' ');
              return (
                <g
                  key={point.id}
                  class={pointClass}
                  role="button"
                  tabindex={0}
                  aria-pressed={active}
                  aria-label={`${point.name} · ${point.elevation.toFixed(1)}°`}
                  onClick={(event) => {
                    event.stopPropagation();
                    chosen.value = active ? null : point.id;
                  }}
                  onKeydown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      event.stopPropagation();
                      chosen.value = active ? null : point.id;
                    }
                  }}
                >
                  <circle class="sky-sat-hit" cx={point.x} cy={point.y} r="8" />
                  <circle class="sky-sat-dot" cx={point.x} cy={point.y} r={active ? 3.8 : 1.55}>
                    <title>
                      {point.name} · {point.elevation.toFixed(1)}°
                    </title>
                  </circle>
                </g>
              );
            })}
            {selectedPoint.value && (
              <g
                class="sky-reticle"
                style={{transform: `translate(${selectedPoint.value.x}px,${selectedPoint.value.y}px)`}}
                fill="none"
                stroke="var(--palette-accent)"
              >
                <circle r="8" opacity=".9" />
                <path d="M 0 0 l 14 -18 h 14" opacity=".7" stroke-width=".65" />
              </g>
            )}
            <path d="M -4 0 H 4 M 0 -4 V 4" stroke="var(--palette-secondary)" stroke-width=".8" />
          </svg>
          <div class="sky-corner sky-corner-bl">
            <div class="sky-target">
              <label for="sky-object">
                {language.t('可见卫星', 'Visible satellite')} <span>{selectionLabel.value}</span>
              </label>
              {picker.value}
              {selectedRecord.value && (
                <RouterLink class="orbit-nav-button" to={'/console?sat=' + selectedRecord.value.noradId}>
                  {language.t('查看轨道', 'View orbit')}
                  <ArrowUpRight size={13} />
                </RouterLink>
              )}
            </div>
          </div>
          <div class="sky-corner sky-corner-br">
            {currentPass.value && selectedRecord.value ? (
              <div class="sky-pass-info">
                <p class="sky-pass-caption">
                  {activePass.value
                    ? language.t('当前过境', 'Current pass')
                    : language.t('下一次过境', 'Next pass')}
                </p>
                <div>
                  <span>{language.t('进入天区', 'Enters sky')}</span>
                  <strong>{formatTime(currentPass.value.start, true, language.locale)}</strong>
                </div>
                <div>
                  <span>{language.t('离开天区', 'Leaves sky')}</span>
                  <strong>{formatTime(currentPass.value.end, true, language.locale)}</strong>
                </div>
                <div>
                  <span>{language.t('天区内时长', 'Time in sky')}</span>
                  <strong>
                    {durationLabel(
                      currentPass.value.end - currentPass.value.start,
                      language.t('分', 'm'),
                      language.t('秒', 's'),
                    )}
                  </strong>
                </div>
                <div>
                  <span>{language.t('最高仰角', 'Peak elevation')}</span>
                  <strong>{currentPass.value.maxElevation.toFixed(1)}°</strong>
                </div>
              </div>
            ) : selectedRecord.value ? (
              <p class="sky-pass-empty">
                {language.t(
                  '未来 6 小时内没有高于最低仰角的过境。',
                  'No pass above the elevation mask in the next 6 hours.',
                )}
              </p>
            ) : (
              <p class="sky-pass-empty">
                {language.t(
                  '点击卫星查看过境轨迹与进出时刻。',
                  'Select a satellite to view its pass track and times.',
                )}
              </p>
            )}
          </div>
          <div class="sky-legend" aria-hidden="true">
            <span>
              <i class="entering" />
              {language.t('进入', 'Entering')}
            </span>
            <span>
              <i class="stable" />
              {language.t('稳定', 'Stable')}
            </span>
            <span>
              <i class="exiting" />
              {language.t('离开', 'Leaving')}
            </span>
          </div>
        </div>
      </section>
    );
  },
  {name: 'ObservationSky', props: ['records', 'angle', 'city', 'lat', 'lon', 'height']},
);
