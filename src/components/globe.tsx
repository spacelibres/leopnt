'use client';
import { useEffect, useRef, useState } from 'react';
import { EARTH_RADIUS, isFresh, scenePosition, surfacePosition, type OrbitRecord } from '@/lib/starlink';
import { useTheme } from './theme-provider';
import { useLanguage } from '@/lib/i18n';

type Props = {
  time: number;
  records: OrbitRecord[];
  selected: number | null;
  showOrbits: boolean;
  zoom: number;
  onSelect: (id: number) => void;
  onZoom?: (delta: number) => boolean;
  interactive?: boolean;
  pageScroll?: boolean;
  sample?: number;
  station?: { lat: number; lon: number } | null;
};

type Vec = { x: number; y: number; z: number };
type Ring = Vec[];
type View = {
  cx: number; cy: number; r: number;
  sinY: number; cosY: number; sinP: number; cosP: number;
  width: number; height: number;
};
type Point2 = [number, number];

const TAU = Math.PI * 2;
const GRID_LAT = [-60, -30, 0, 30, 60];
const GRID_LON = Array.from({ length: 12 }, (_, index) => index * 30);

let landPromise: Promise<Ring[]> | null = null;

function loadLand(): Promise<Ring[]> {
  if (!landPromise) {
    landPromise = fetch('/land.json')
      .then(response => response.json())
      .then((polygons: number[][][][]) => {
        const rings: Ring[] = [];
        for (const polygon of polygons) for (const ring of polygon) {
          const points: Ring = [];
          for (const [lon, lat] of ring) {
            const [x, y, z] = surfacePosition(lat, lon, 1);
            points.push({ x, y, z });
          }
          if (points.length > 2) rings.push(points);
        }
        return rings;
      })
      .catch(() => []);
  }
  return landPromise;
}

const gridLat = GRID_LAT.map(lat => Array.from({ length: 91 }, (_, index) => {
  const [x, y, z] = surfacePosition(lat, index * 4 - 180, 1);
  return { x, y, z };
}));
const gridLon = GRID_LON.map(lon => Array.from({ length: 91 }, (_, index) => {
  const [x, y, z] = surfacePosition(index * 2 - 90, lon, 1);
  return { x, y, z };
}));

function rotatedZ(point: Vec, view: View) {
  const z1 = -point.x * view.sinY + point.z * view.cosY;
  return point.y * view.sinP + z1 * view.cosP;
}

function project(point: Vec, view: View): [number, number] {
  const x1 = point.x * view.cosY + point.z * view.sinY;
  const z1 = -point.x * view.sinY + point.z * view.cosY;
  const y2 = point.y * view.cosP - z1 * view.sinP;
  return [view.cx + x1 * view.r, view.cy - y2 * view.r];
}

function clipRing(ring: Ring, view: View): Point2[] {
  const out: Point2[] = [];
  for (let index = 0; index < ring.length; index++) {
    const a = ring[index], b = ring[(index + 1) % ring.length];
    const az = rotatedZ(a, view), bz = rotatedZ(b, view);
    if (az >= 0) out.push(project(a, view));
    if ((az >= 0) !== (bz >= 0)) {
      const t = az / (az - bz);
      out.push(project({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }, view));
    }
  }
  return out;
}

function rgba(hex: string, alpha: number) {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.split('').map(char => char + char).join('') : value;
  const number = Number.parseInt(full, 16);
  if (!Number.isFinite(number)) return `rgba(255,255,255,${alpha})`;
  return `rgba(${(number >> 16) & 255},${(number >> 8) & 255},${number & 255},${alpha})`;
}

export function Globe(props: Props) {
  const { t } = useLanguage();
  const { palette } = useTheme();
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const onZoomRef = useRef(props.onZoom);
  onZoomRef.current = props.onZoom;
  const paletteRef = useRef(palette.colors);
  paletteRef.current = palette.colors;
  const [state, setState] = useState<'loading' | 'ready' | 'fallback'>('loading');

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { alpha: true });
    if (!context) {
      setState('fallback');
      return;
    }
    setState('loading');
    canvas.setAttribute('aria-hidden', 'true');
    element.appendChild(canvas);

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let sourceRecords = latest.current.records;
    let sample = Math.max(1, Math.floor(latest.current.sample ?? 1));
    let displayRecords = sample > 1 ? sourceRecords.filter((_, index) => index % sample === 0) : sourceRecords;
    let recordById = new Map(sourceRecords.map(record => [record.noradId, record]));
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let width = 0, height = 0;
    let yaw = 0.18, pitch = -0.16;
    let dragging = false, dragged = false, lastX = 0, lastY = 0;
    let land: Ring[] = [];
    let positions: (Vec | null)[] = [];
    let lastTime = Number.NaN;
    let trace: Vec[] = [];
    let lastTraceKey = '';
    let frame = 0, last = 0;
    let onScreen = true;

    const resize = () => {
      const box = element.getBoundingClientRect();
      width = Math.max(1, box.width);
      height = Math.max(1, box.height);
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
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
      const zoom = latest.current.zoom;
      const scale = Math.max(0.55, Math.min(2.25, 1 + zoom * 0.09));
      return {
        cx: width / 2, cy: height / 2,
        r: Math.min(width, height) * 0.405 * scale,
        sinY: Math.sin(yaw), cosY: Math.cos(yaw),
        sinP: Math.sin(pitch), cosP: Math.cos(pitch),
        width, height,
      };
    };

    const updatePositions = () => {
      const recordsNow = latest.current.records;
      const sampleNow = Math.max(1, Math.floor(latest.current.sample ?? 1));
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
      const time = latest.current.time;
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

    const updateTrace = () => {
      const selected = latest.current.selected;
      const record = selected === null ? undefined : recordById.get(selected);
      if (!record) {
        trace = [];
        lastTraceKey = '';
        return;
      }
      const key = `${selected}:${Math.round(latest.current.time / 60000)}`;
      if (key === lastTraceKey) return;
      lastTraceKey = key;
      const period = 86400000 / record.meanMotion;
      const next: Vec[] = [];
      for (let index = 0; index <= 180; index++) {
        const position = scenePosition(record, latest.current.time + period * index / 180);
        if (position) next.push({
          x: position[0] / EARTH_RADIUS,
          y: position[1] / EARTH_RADIUS,
          z: position[2] / EARTH_RADIUS,
        });
      }
      trace = next;
    };

    const draw = () => {
      context.clearRect(0, 0, width, height);
      const colors = paletteRef.current;
      const view = makeView();
      const { cx, cy, r } = view;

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
        for (const ring of land) {
          const clipped = clipRing(ring, view);
          if (clipped.length < 3) continue;
          path.moveTo(clipped[0][0], clipped[0][1]);
          for (let index = 1; index < clipped.length; index++) path.lineTo(clipped[index][0], clipped[index][1]);
          path.closePath();
        }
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

      // Selected orbit trace.
      if (latest.current.showOrbits && trace.length) {
        context.strokeStyle = rgba(colors.accent, 0.82);
        context.lineWidth = 0.8;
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
      updatePositions();
      context.beginPath();
      for (const position of positions) {
        if (!position || rotatedZ(position, view) < 0) continue;
        const [x, y] = project(position, view);
        context.rect(x - 0.7, y - 0.7, 1.4, 1.4);
      }
      context.fillStyle = rgba(colors.primary, 0.82);
      context.fill();

      const selected = latest.current.selected;
      if (selected !== null) {
        const index = displayRecords.findIndex(record => record.noradId === selected);
        const position = index >= 0 ? positions[index] : null;
        if (position && rotatedZ(position, view) >= 0) {
          const [x, y] = project(position, view);
          context.strokeStyle = rgba(colors.accent, 0.95);
          context.lineWidth = 1;
          context.beginPath();
          context.arc(x, y, 6, 0, TAU);
          context.stroke();
          context.fillStyle = colors.planetOnDark;
          context.beginPath();
          context.arc(x, y, 2.2, 0, TAU);
          context.fill();
        }
      }

      // Observer marker.
      const station = latest.current.station;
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
      if (!dragging && !latest.current.interactive && !reduced.matches) yaw += delta * 0.06;
      updateTrace();
      draw();
    };

    const pick = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left, y = clientY - rect.top;
      const view = makeView();
      updatePositions();
      let best = -1;
      let bestDistance = 64;
      for (let index = 0; index < positions.length; index++) {
        const position = positions[index];
        if (!position || rotatedZ(position, view) < 0) continue;
        const [px, py] = project(position, view);
        const distance = (px - x) ** 2 + (py - y) ** 2;
        if (distance < bestDistance) { bestDistance = distance; best = index; }
      }
      if (best >= 0) latest.current.onSelect(displayRecords[best].noradId);
    };

    const down = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0) return;
      dragging = true;
      dragged = false;
      lastX = event.clientX;
      lastY = event.clientY;
      try { canvas.setPointerCapture(event.pointerId); } catch {}
    };
    const move = (event: PointerEvent) => {
      if (!dragging) return;
      const dx = event.clientX - lastX, dy = event.clientY - lastY;
      if (Math.abs(dx) + Math.abs(dy) > 2) dragged = true;
      lastX = event.clientX;
      lastY = event.clientY;
      yaw += dx * 0.0075;
      pitch = Math.max(-1.12, Math.min(1.12, pitch + dy * 0.0075));
    };
    const up = (event: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      try { canvas.releasePointerCapture(event.pointerId); } catch {}
      if (!dragged) pick(event.clientX, event.clientY);
    };
    const cancel = () => { dragging = false; };
    const wheel = (event: WheelEvent) => {
      if (!onZoomRef.current || Math.abs(event.deltaY) < 1) return;
      const handled = onZoomRef.current(event.deltaY < 0 ? 1 : -1);
      if (handled) event.preventDefault();
    };
    canvas.addEventListener('wheel', wheel, { passive: false });
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', cancel);

    loadLand().then(value => { land = value; });
    setState('ready');
    frame = requestAnimationFrame(drawLoop);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      visibility.disconnect();
      canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', cancel);
      canvas.remove();
    };
  }, []);

  return <div className="globe-stage" ref={host} data-globe-state={state} data-globe-appearance="instrument"
    style={props.pageScroll ? { touchAction: 'pan-y' } : undefined}
    role={state === 'ready' ? 'img' : undefined}
    aria-label={state === 'ready' ? t('真实 Starlink 全量卫星点云与选中卫星 SGP4 轨迹', 'Starlink satellite positions and the selected satellite’s SGP4 orbit') : undefined}>
    {state === 'loading' && <div className="globe-loading" role="status"><div className="loading-orbit" /><span>{t('正在构建轨道视图', 'Preparing the orbital view')}</span></div>}
    {state === 'fallback' && <div className="globe-fallback"><div className="fallback-planet" /><span>{t('当前设备未启用 Canvas 2D', 'Canvas 2D is unavailable on this device.')}<br />{t('可继续使用列表、时间轴与机会分析', 'You can still use the list, timeline and pass analysis.')}</span></div>}
  </div>;
}
