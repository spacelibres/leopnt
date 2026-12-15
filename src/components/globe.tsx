import {defineComponent, shallowRef, onMounted, onBeforeUnmount} from 'vue';
import {EARTH_RADIUS, isFresh, scenePosition, surfacePosition, type OrbitRecord} from '@/lib/starlink';
import {project, rotatedZ, traceRing, type Ring, type Vec, type View} from '@/lib/sphere-geometry';
import {useTheme} from './theme-provider';
import {useLanguage} from '@/lib/i18n';

type Props = {
  time: number;
  records: OrbitRecord[];
  zoom: number;
  selected: number | null;
  showOrbits: boolean;
  onSelect: (id: number) => void;
  onZoom?: (delta: number) => boolean;
  interactive?: boolean;
  pageScroll?: boolean;
  canvasZoom?: boolean;
  sample?: number;
  live?: boolean;
  liveOrigin?: number;
  station?: {lat: number; lon: number} | null;
};

const TAU = Math.PI * 2;
const LIVE_TIME_SCALE = 60;
const GRID_LAT = [-60, -30, 0, 30, 60];
const GRID_LON = Array.from({length: 12}, (_, index) => index * 30);

let landPromise: Promise<Ring[]> | null = null;

function loadLand(): Promise<Ring[]> {
  if (!landPromise) {
    landPromise = fetch('/land.json')
      .then((response) => response.json())
      .then((polygons: number[][][][]) => {
        const rings: Ring[] = [];
        for (const polygon of polygons)
          for (const ring of polygon) {
            const points: Ring = [];
            for (const [lon, lat] of ring) {
              const [x, y, z] = surfacePosition(lat, lon, 1);
              points.push({x, y, z});
            }
            if (points.length > 2) rings.push(points);
          }
        return rings;
      })
      .catch(() => []);
  }
  return landPromise;
}

const gridLat = GRID_LAT.map((lat) =>
  Array.from({length: 91}, (_, index) => {
    const [x, y, z] = surfacePosition(lat, index * 4 - 180, 1);
    return {x, y, z};
  }),
);
const gridLon = GRID_LON.map((lon) =>
  Array.from({length: 91}, (_, index) => {
    const [x, y, z] = surfacePosition(index * 2 - 90, lon, 1);
    return {x, y, z};
  }),
);

function rgba(hex: string, alpha: number) {
  const value = hex.replace('#', '');
  const full =
    value.length === 3
      ? value
          .split('')
          .map((char) => char + char)
          .join('')
      : value;
  const number = Number.parseInt(full, 16);
  if (!Number.isFinite(number)) return `rgba(255,255,255,${alpha})`;
  return `rgba(${(number >> 16) & 255},${(number >> 8) & 255},${number & 255},${alpha})`;
}

export const Globe = defineComponent(
  (props: Props) => {
    const language = useLanguage();
    const theme = useTheme();
    const host = shallowRef<HTMLDivElement | null>(null);
    const state = shallowRef<'loading' | 'ready' | 'fallback'>('loading');
    let stopGlobe: (() => void) | undefined;

    onMounted(() => {
      const element = host.value;
      if (!element) return;
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d', {alpha: true});
      if (!context) {
        state.value = 'fallback';
        return;
      }
      state.value = 'loading';
      canvas.setAttribute('aria-hidden', 'true');
      canvas.style.transformOrigin = '50% 50%';
      if (props.canvasZoom) canvas.style.pointerEvents = 'none';
      element.appendChild(canvas);

      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
      let sourceRecords = props.records;
      let sample = Math.max(1, Math.floor(props.sample ?? 1));
      let displayRecords = sample > 1 ? sourceRecords.filter((_, index) => index % sample === 0) : sourceRecords;
      let recordById = new Map(sourceRecords.map(record => [record.noradId, record]));
      let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      let width = 0, height = 0;
      let yaw = 0.18, pitch = -0.16;
      let dragging = false, dragged = false, pressX = 0, pressY = 0, lastX = 0, lastY = 0;
      let hoverPointer: {x: number; y: number} | null = null;
      let land: Ring[] = [];
      let positions: (Vec | null)[] = [];
      let lastTime = Number.NaN;
      let trace: Vec[] = [];
      let lastTraceKey = '';
      let frame = 0, last = 0;
      let onScreen = true;
      let appliedScale = 0;
      let liveOrigin = props.liveOrigin ?? props.time;
      let liveAnchor = Date.now();
      let liveTime = liveOrigin;
      let lastLiveUpdate = 0;
      const readTime = () => props.live ? liveTime : props.time;

      const stageScale = () => Math.max(0.55, Math.min(2.25, 1 + props.zoom * 0.09));
      const canvasScale = () => Math.max(0.65, Math.min(1.6, 1 + props.zoom * 0.075));

      const resize = () => {
        const box = element.getBoundingClientRect();
        width = Math.max(1, box.width);
        height = Math.max(1, box.height);
        const quality = props.canvasZoom ? Math.max(1, canvasScale()) : 1;
        dpr = Math.min(window.devicePixelRatio || 1, 1.5) * quality;
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        context.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      const observer = new ResizeObserver(resize);
      observer.observe(element);
      resize();

      const visibility = new IntersectionObserver(entries => {
        onScreen = entries[0]?.isIntersecting ?? true;
      }, { rootMargin: '120px' });
      visibility.observe(element);

      const makeView = (): View => {
        const scale = props.canvasZoom ? 1 : stageScale();
        return {
          cx: width / 2, cy: height / 2,
          r: Math.min(width, height) * 0.405 * scale,
          sinY: Math.sin(yaw), cosY: Math.cos(yaw),
          sinP: Math.sin(pitch), cosP: Math.cos(pitch),
          width, height,
        };
      };

      const updatePositions = (time = readTime()) => {
        const recordsNow = props.records;
        const sampleNow = Math.max(1, Math.floor(props.sample ?? 1));
        if (recordsNow !== sourceRecords || sampleNow !== sample) {
          sourceRecords = recordsNow;
          sample = sampleNow;
          displayRecords = sample > 1 ? sourceRecords.filter((_, index) => index % sample === 0) : sourceRecords;
          recordById = new Map(sourceRecords.map(record => [record.noradId, record]));
          positions = [];
          lastTime = Number.NaN;
          trace = [];
          lastTraceKey = '';
        }
        if (time === lastTime) return;
        lastTime = time;
        const next: (Vec | null)[] = new Array(displayRecords.length);
        for (let index = 0; index < displayRecords.length; index++) {
          const record = displayRecords[index];
          const position = isFresh(record, time) ? scenePosition(record, time) : null;
          next[index] = position ? {
            x: position[0] / EARTH_RADIUS,
            y: position[1] / EARTH_RADIUS,
            z: position[2] / EARTH_RADIUS,
          } : null;
        }
        positions = next;
      };

      const updateTrace = (selected: number | null, time = readTime()) => {
        const record = selected === null ? undefined : recordById.get(selected);
        if (!record) {
          trace = [];
          lastTraceKey = '';
          return;
        }
        const key = `${selected}:${time}`;
        if (key === lastTraceKey) return;
        lastTraceKey = key;
        const period = 86400000 / record.meanMotion;
        const next: Vec[] = [];
        for (let index = 0; index <= 180; index++) {
          const position = scenePosition(record, time + period * index / 180);
          if (position) next.push({
            x: position[0] / EARTH_RADIUS,
            y: position[1] / EARTH_RADIUS,
            z: position[2] / EARTH_RADIUS,
          });
        }
        trace = next;
      };

      const hitTest = (clientX: number, clientY: number, radius: number, view: View) => {
        const rect = element.getBoundingClientRect();
        if (clientX < rect.left || clientX >= rect.right || clientY < rect.top || clientY >= rect.bottom) return -1;
        const scale = props.canvasZoom ? canvasScale() : 1;
        const x = width / 2 + (clientX - rect.left - width / 2) / scale;
        const y = height / 2 + (clientY - rect.top - height / 2) / scale;
        let best = -1;
        let bestDistance = (radius / scale) ** 2;
        for (let index = 0; index < positions.length; index++) {
          const position = positions[index];
          if (!position || rotatedZ(position, view) < 0) continue;
          const [px, py] = project(position, view);
          const distance = (px - x) ** 2 + (py - y) ** 2;
          if (distance < bestDistance) { bestDistance = distance; best = index; }
        }
        return best;
      };

      const draw = () => {
        const now = performance.now();
        if (props.live && now - lastLiveUpdate >= 100) {
          lastLiveUpdate = now;
          const origin = props.liveOrigin ?? props.time;
          const realNow = Date.now();
          if (origin !== liveOrigin) {
            liveOrigin = origin;
            liveAnchor = realNow;
          }
          liveTime = liveOrigin + (realNow - liveAnchor) * LIVE_TIME_SCALE;
        }
        const frameTime = readTime();
        context.clearRect(0, 0, width, height);
        const colors = theme.palette.colors;
        const view = makeView();
        const { cx, cy, r } = view;
        updatePositions(frameTime);
        // Resolve against the current projection even while the pointer stays still during playback.
        const hovered = hoverPointer ? hitTest(hoverPointer.x, hoverPointer.y, 4, view) : -1;
        const previewing = hovered >= 0;
        const activeId = previewing ? displayRecords[hovered].noradId : props.selected;
        updateTrace(previewing || props.showOrbits ? activeId : null, frameTime);
        element.style.cursor = previewing ? 'pointer' : '';

        // Atmosphere halo behind the planet.
        const halo = context.createRadialGradient(cx, cy, r * 0.82, cx, cy, r * 1.16);
        halo.addColorStop(0, rgba(colors.primary, 0));
        halo.addColorStop(0.62, rgba(colors.primary, 0.12));
        halo.addColorStop(1, rgba(colors.primary, 0));
        context.fillStyle = halo;
        context.beginPath();
        context.arc(cx, cy, r * 1.16, 0, TAU);
        context.fill();

        // Planet body.
        context.beginPath();
        context.arc(cx, cy, r, 0, TAU);
        context.fillStyle = colors.deep;
        context.fill();
        const sheen = context.createRadialGradient(cx - r * 0.35, cy - r * 0.34, r * 0.08, cx, cy, r * 1.04);
        sheen.addColorStop(0, rgba(colors.primary, 0.2));
        sheen.addColorStop(0.55, rgba(colors.primary, 0.06));
        sheen.addColorStop(1, rgba(colors.deep, 0));
        context.fillStyle = sheen;
        context.fill();

        // Land, clipped to the visible hemisphere.
        if (land.length) {
          const path = new Path2D();
          for (const ring of land) traceRing(path, ring, view);
          context.fillStyle = rgba(colors.primary, 0.56);
          context.fill(path);
          context.strokeStyle = rgba(colors.surface, 0.5);
          context.lineWidth = 0.6;
          context.stroke(path);
        }

        // Lat/lon grid, only on the front hemisphere.
        context.strokeStyle = rgba(colors.primary, 0.15);
        context.lineWidth = 0.5;
        for (const line of [...gridLat, ...gridLon]) {
          context.beginPath();
          let drawing = false;
          for (const point of line) {
            if (rotatedZ(point, view) >= 0) {
              const [x, y] = project(point, view);
              if (drawing) context.lineTo(x, y);
              else { context.moveTo(x, y); drawing = true; }
            } else {
              drawing = false;
            }
          }
          context.stroke();
        }

        // Limb and soft terminator.
        context.strokeStyle = rgba(colors.primary, 0.4);
        context.lineWidth = 0.9;
        context.beginPath();
        context.arc(cx, cy, r, 0, TAU);
        context.stroke();
        context.save();
        context.beginPath();
        context.arc(cx, cy, r, 0, TAU);
        context.clip();
        const shade = context.createRadialGradient(cx - r * 0.32, cy - r * 0.34, r * 0.18, cx + r * 0.3, cy + r * 0.28, r * 1.25);
        shade.addColorStop(0, 'rgba(0,0,0,0)');
        shade.addColorStop(0.7, 'rgba(0,0,0,0.1)');
        shade.addColorStop(1, 'rgba(0,0,0,0.42)');
        context.fillStyle = shade;
        context.fillRect(cx - r, cy - r, r * 2, r * 2);
        context.restore();

        if (trace.length) {
          context.strokeStyle = rgba(colors.accent, 0.82);
          context.lineWidth = previewing ? 1.4 : 0.8;
          context.beginPath();
          let drawing = false;
          for (const point of trace) {
            if (rotatedZ(point, view) >= 0) {
              const [x, y] = project(point, view);
              if (drawing) context.lineTo(x, y);
              else { context.moveTo(x, y); drawing = true; }
            } else {
              drawing = false;
            }
          }
          context.stroke();
        }

        // Satellite point cloud, one batched path.
        context.beginPath();
        for (const position of positions) {
          if (!position || rotatedZ(position, view) < 0) continue;
          const [x, y] = project(position, view);
          context.rect(x - 0.7, y - 0.7, 1.4, 1.4);
        }
        context.fillStyle = rgba(colors.primary, 0.82);
        context.fill();

        if (activeId !== null) {
          const index = previewing ? hovered : displayRecords.findIndex(record => record.noradId === activeId);
          const point = positions[index];
          if (point && rotatedZ(point, view) >= 0) {
            const [x, y] = project(point, view);
            context.save();
            if (previewing) {
              context.shadowColor = colors.accent;
              context.shadowBlur = 7;
              context.fillStyle = colors.accent;
            } else {
              context.strokeStyle = rgba(colors.accent, 0.95);
              context.lineWidth = 1;
              context.beginPath();
              context.arc(x, y, 6, 0, TAU);
              context.stroke();
              context.fillStyle = colors.planetOnDark;
            }
            context.beginPath();
            context.arc(x, y, previewing ? 3.2 : 2.2, 0, TAU);
            context.fill();
            context.restore();
          }
        }

        // Observer marker.
        const station = props.station;
        if (station) {
          const [sx, sy, sz] = surfacePosition(station.lat, station.lon, 1.012);
          const point = { x: sx, y: sy, z: sz };
          if (rotatedZ(point, view) >= 0) {
            const [x, y] = project(point, view);
            context.fillStyle = colors.planetOnDark;
            context.beginPath();
            context.arc(x, y, 2.4, 0, TAU);
            context.fill();
          }
        }
      };

      const drawLoop = () => {
        frame = requestAnimationFrame(drawLoop);
        if (!onScreen || document.visibilityState === 'hidden') return;
        const now = performance.now();
        if (now - last < (reduced.matches ? 120 : 50)) return;
        const delta = Math.min((now - last) / 1000, 0.1);
        last = now;
        if (!dragging && !props.interactive && !reduced.matches) yaw += delta * 0.06;
        const scale = props.canvasZoom ? canvasScale() : 1;
        if (Math.abs(scale - appliedScale) > 0.002) {
          appliedScale = scale;
          canvas.style.transform = scale === 1 ? '' : `scale(${scale.toFixed(3)})`;
          if (props.canvasZoom) resize();
        }
        draw();
      };

      const down = (event: PointerEvent) => {
        if (!event.isPrimary || event.button !== 0) return;
        hoverPointer = null;
        dragging = true;
        dragged = false;
        pressX = event.clientX;
        pressY = event.clientY;
        lastX = event.clientX;
        lastY = event.clientY;
        try { element.setPointerCapture(event.pointerId); } catch {}
      };
      const move = (event: PointerEvent) => {
        if (!event.isPrimary) return;
        if (!dragging) {
          if (event.pointerType !== 'touch') hoverPointer = {x: event.clientX, y: event.clientY};
          return;
        }
        const dx = event.clientX - lastX, dy = event.clientY - lastY;
        if (Math.hypot(event.clientX - pressX, event.clientY - pressY) > 2) dragged = true;
        lastX = event.clientX;
        lastY = event.clientY;
        yaw += dx * 0.0075;
        pitch = Math.max(-1.12, Math.min(1.12, pitch + dy * 0.0075));
      };
      const up = (event: PointerEvent) => {
        if (!dragging) return;
        dragging = false;
        try { element.releasePointerCapture(event.pointerId); } catch {}
        if (!dragged) {
          updatePositions();
          const index = hitTest(event.clientX, event.clientY, 8, makeView());
          if (index >= 0) props.onSelect(displayRecords[index].noradId);
          if (event.pointerType !== 'touch') hoverPointer = {x: event.clientX, y: event.clientY};
        }
      };
      const clearHover = () => { hoverPointer = null; };
      const cancel = () => { dragging = false; clearHover(); };
      const wheel = (event: WheelEvent) => {
        if (!props.onZoom || Math.abs(event.deltaY) < 1) return;
        const handled = props.onZoom(event.deltaY < 0 ? 1 : -1);
        if (handled) event.preventDefault();
      };
      element.addEventListener('wheel', wheel, { passive: false });
      element.addEventListener('pointerdown', down);
      element.addEventListener('pointermove', move);
      element.addEventListener('pointerup', up);
      element.addEventListener('pointercancel', cancel);
      element.addEventListener('pointerleave', clearHover);

      loadLand().then(value => { land = value; });
      state.value = 'ready';
      frame = requestAnimationFrame(drawLoop);

      stopGlobe = () => {
        cancelAnimationFrame(frame);
        observer.disconnect();
        visibility.disconnect();
        element.removeEventListener('wheel', wheel);
        element.removeEventListener('pointerdown', down);
        element.removeEventListener('pointermove', move);
        element.removeEventListener('pointerup', up);
        element.removeEventListener('pointercancel', cancel);
        element.removeEventListener('pointerleave', clearHover);
        canvas.remove();
      };
    });
    onBeforeUnmount(() => stopGlobe?.());

    return () => (
      <div
        class="globe-stage"
        ref={host}
        data-globe-state={state.value}
        data-globe-appearance="instrument"
        style={props.pageScroll ? {touchAction: 'pan-y'} : undefined}
        role={state.value === 'ready' ? 'img' : undefined}
        aria-label={
          state.value === 'ready'
            ? language.t(
                'Starlink 卫星点云。悬停预览轨道，点击选中卫星。',
                'Starlink satellite positions. Hover to preview an orbit or click to select a satellite.',
              )
            : undefined
        }
      >
        {state.value === 'loading' && (
          <div class="globe-loading" role="status">
            <div class="loading-orbit" />
            <span>{language.t('正在构建轨道视图', 'Preparing the orbital view')}</span>
          </div>
        )}
        {state.value === 'fallback' && (
          <div class="globe-fallback">
            <div class="fallback-planet" />
            <span>
              {language.t('当前设备未启用 Canvas 2D', 'Canvas 2D is unavailable on this device.')}
              <br />
              {language.t(
                '可继续使用列表、时间轴与机会分析',
                'You can still use the list, timeline and pass analysis.',
              )}
            </span>
          </div>
        )}
      </div>
    );
  },
  {
    name: 'Globe',
    props: [
      'time',
      'records',
      'zoom',
      'selected',
      'showOrbits',
      'onSelect',
      'onZoom',
      'interactive',
      'pageScroll',
      'canvasZoom',
      'sample',
      'live',
      'liveOrigin',
      'station',
    ],
  },
);
