import {defineComponent, onMounted, ref, watch} from 'vue';
import {useCatalog} from './catalog-provider';
import {useTheme} from './theme-provider';
import {useIpLocation} from '@/hooks/use-ip-location';
import {EARTH_RADIUS, isFresh, MAX_AGE_HOURS, scenePosition, surfacePosition} from '@/lib/starlink';
import {project, rotatedZ, traceRing, type Ring, type Vec, type View} from '@/lib/sphere-geometry';
import type {PitchAct, PitchVisual} from '@/lib/pitch-content';

type Style = {
  scale: number; x: number; y: number; spin: number;
  rings: number; stars: number; point: number;
  arc: number; ground: number; scan: number;
};
type Rgb = {r: number; g: number; b: number};

const TAU = Math.PI * 2;
const LIVE_TIME_SCALE = 60;
const ACT_KEYS: (keyof Style)[] = ['scale', 'x', 'y', 'spin', 'rings', 'stars', 'point', 'arc', 'ground', 'scan'];
const styles: Record<PitchVisual, Style> = {
  earth: {scale: 1, x: 0.6, y: 0.52, spin: 0.045, rings: 2, stars: 1000, point: 1, arc: 0, ground: 0, scan: 0},
  swarm: {scale: 1.08, x: 0.62, y: 0.5, spin: 0.075, rings: 4, stars: 850, point: 1.25, arc: 0, ground: 0, scan: 0},
  signal: {scale: 1.02, x: 0.57, y: 0.55, spin: 0.03, rings: 2, stars: 700, point: 0.85, arc: 1, ground: 0, scan: 1},
  orbit: {scale: 0.98, x: 0.6, y: 0.5, spin: 0.06, rings: 3, stars: 1100, point: 1, arc: 0, ground: 0, scan: 0},
  market: {scale: 1.02, x: 0.6, y: 0.58, spin: 0.03, rings: 1, stars: 550, point: 0.8, arc: 0, ground: 1, scan: 0},
  grid: {scale: 1.04, x: 0.59, y: 0.53, spin: 0.04, rings: 3, stars: 500, point: 0.9, arc: 1, ground: 0.7, scan: 0},
  risk: {scale: 1.06, x: 0.55, y: 0.55, spin: 0.02, rings: 1, stars: 400, point: 0.75, arc: 1, ground: 0, scan: 1},
  vision: {scale: 0.94, x: 0.6, y: 0.53, spin: 0.05, rings: 2, stars: 1200, point: 0.9, arc: 0, ground: 0, scan: 0},
};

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

const stars = Array.from({length: 1200}, () => ({
  x: Math.random(), y: Math.random(), depth: 0.25 + Math.random() * 0.75, size: 0.5 + Math.random() * 1.1,
}));

function hexToRgb(hex: string): Rgb {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.split('').map(char => char + char).join('') : value;
  const number = Number.parseInt(full, 16);
  if (!Number.isFinite(number)) return {r: 255, g: 255, b: 255};
  return {r: (number >> 16) & 255, g: (number >> 8) & 255, b: number & 255};
}
function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return {r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t};
}
function css(rgb: Rgb, alpha: number) {
  return `rgba(${Math.round(rgb.r)},${Math.round(rgb.g)},${Math.round(rgb.b)},${alpha})`;
}
function actTint(act: PitchAct, primary: Rgb, secondary: Rgb, accent: Rgb): Rgb {
  switch (act) {
    case 'context': return mixRgb(primary, secondary, 0.35);
    case 'technology': return mixRgb(secondary, primary, 0.16);
    case 'market': return mixRgb(accent, secondary, 0.22);
    case 'future': return mixRgb(accent, primary, 0.44);
  }
}

const gridLat = [-60, -30, 0, 30, 60].map(lat => Array.from({length: 73}, (_, index) => {
  const [x, y, z] = surfacePosition(lat, index * 5 - 180, 1);
  return {x, y, z};
}));
const gridLon = Array.from({length: 12}, (_, index) => index * 30).map(lon => Array.from({length: 73}, (_, index) => {
  const [x, y, z] = surfacePosition(index * 2.5 - 90, lon, 1);
  return {x, y, z};
}));

export const PitchScene = defineComponent((props: {mode: PitchVisual; act: PitchAct}) => {
  const host = ref<HTMLDivElement | null>(null);
  const source = useCatalog();
  const theme = useTheme();
  const geo = useIpLocation();
  const state = ref<'loading' | 'ready' | 'fallback'>('loading');
  onMounted(() => {
    watch([() => source.catalog, () => theme.palette] as const, ([catalog, palette], _, onCleanup) => {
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
      element.appendChild(canvas);

      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
      const records = catalog?.records ?? [];
      const displayRecords = records.filter((_, index) => index % 2 === 0);
      const epoch = catalog ? Date.parse(catalog.latestEpoch) : Date.now();
      const realStart = Date.now();
      const liveBase = Math.abs(realStart - epoch) > MAX_AGE_HOURS * 3600000 ? epoch : realStart;
      const clockStart = performance.now();
      const buildCloud = (time: number) => {
        const points: Vec[] = [];
        for (const record of displayRecords) {
          if (!isFresh(record, time)) continue;
          const position = scenePosition(record, time);
          if (position) points.push({x: position[0] / EARTH_RADIUS, y: position[1] / EARTH_RADIUS, z: position[2] / EARTH_RADIUS});
        }
        return points;
      };
      let cloud = buildCloud(liveBase);
      const trackRecords = [records[Math.floor(records.length * 0.12)], records[Math.floor(records.length * 0.48)], records[Math.floor(records.length * 0.78)]]
        .filter((record): record is NonNullable<typeof record> => Boolean(record));
      const tracks: Vec[][] = trackRecords.map(record => {
        const period = 86400000 / record.meanMotion;
        const points: Vec[] = [];
        for (let index = 0; index <= 180; index++) {
          const position = scenePosition(record, epoch + period * index / 180);
          if (position) points.push({x: position[0] / EARTH_RADIUS, y: position[1] / EARTH_RADIUS, z: position[2] / EARTH_RADIUS});
        }
        return points;
      }).filter(points => points.length > 1);
      let land: Ring[] = [];
      loadLand().then(value => {land = value;});

      let width = 0, height = 0;
      let yaw = 0.25, pitch = -0.12, elapsed = 0;
      let frame = 0, last = 0;
      let dpr = Math.min(window.devicePixelRatio || 1, 1.35);

      const colors = palette.colors;
      const primary = hexToRgb(colors.primary);
      const secondary = hexToRgb(colors.secondary);
      const accent = hexToRgb(colors.accent);
      const deep = hexToRgb(colors.deep);
      const surface = hexToRgb(colors.surface);
      const start = styles[props.mode];
      const current: Style = {...start};
      let tint = actTint(props.act, primary, secondary, accent);

      const resize = () => {
        const box = element.getBoundingClientRect();
        width = Math.max(1, box.width);
        height = Math.max(1, box.height);
        dpr = Math.min(window.devicePixelRatio || 1, 1.35);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        context.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      const observer = new ResizeObserver(resize);
      observer.observe(element);
      resize();

      const drawStars = (count: number) => {
        context.beginPath();
        for (let index = 0; index < Math.min(count, stars.length); index++) {
          const star = stars[index];
          const drift = yaw * 18 * star.depth;
          const x = ((star.x * width + drift) % width + width) % width;
          const y = (star.y * height + height) % height;
          context.rect(x, y, star.size, star.size);
        }
        context.fillStyle = css(surface, 0.55);
        context.fill();
      };

      const drawGround = (cx: number, cy: number, r: number, strength: number) => {
        const y0 = cy + r * 1.06;
        context.strokeStyle = css(tint, 0.12 * strength);
        context.lineWidth = 0.5;
        const step = width / 14;
        for (let index = -7; index <= 7; index++) {
          context.beginPath();
          context.moveTo(cx + index * step * 0.16, y0);
          context.lineTo(cx + index * step, height);
          context.stroke();
        }
        for (let index = 1; index <= 4; index++) {
          const y = y0 + (height - y0) * Math.pow(index / 4, 1.7);
          context.beginPath();
          context.moveTo(0, y);
          context.lineTo(width, y);
          context.stroke();
        }
      };

      const drawGlobe = (cx: number, cy: number, r: number, spinYaw: number, pitchAngle: number) => {
        const view: View = {
          cx, cy, r,
          sinY: Math.sin(spinYaw), cosY: Math.cos(spinYaw),
          sinP: Math.sin(pitchAngle), cosP: Math.cos(pitchAngle),
          width, height,
        };
        const halo = context.createRadialGradient(cx, cy, r * 0.8, cx, cy, r * 1.2);
        halo.addColorStop(0, css(tint, 0));
        halo.addColorStop(0.65, css(tint, 0.13));
        halo.addColorStop(1, css(tint, 0));
        context.fillStyle = halo;
        context.beginPath();
        context.arc(cx, cy, r * 1.2, 0, TAU);
        context.fill();

        context.beginPath();
        context.arc(cx, cy, r, 0, TAU);
        context.fillStyle = css(deep, 1);
        context.fill();
        const sheen = context.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.08, cx, cy, r * 1.05);
        sheen.addColorStop(0, css(primary, 0.22));
        sheen.addColorStop(0.55, css(primary, 0.06));
        sheen.addColorStop(1, css(deep, 0));
        context.fillStyle = sheen;
        context.fill();

        if (land.length) {
          const path = new Path2D();
          for (const ring of land) traceRing(path, ring, view);
          context.fillStyle = css(primary, 0.5);
          context.fill(path);
          context.strokeStyle = css(surface, 0.45);
          context.lineWidth = 0.6;
          context.stroke(path);
        }

        context.strokeStyle = css(tint, 0.14);
        context.lineWidth = 0.5;
        for (const line of [...gridLat, ...gridLon]) {
          context.beginPath();
          let drawing = false;
          for (const point of line) {
            if (rotatedZ(point, view) >= 0) {
              const [x, y] = project(point, view);
              if (drawing) context.lineTo(x, y);
              else {context.moveTo(x, y); drawing = true;}
            } else {
              drawing = false;
            }
          }
          context.stroke();
        }

        context.strokeStyle = css(tint, 0.42);
        context.lineWidth = 0.9;
        context.beginPath();
        context.arc(cx, cy, r, 0, TAU);
        context.stroke();
        context.save();
        context.beginPath();
        context.arc(cx, cy, r, 0, TAU);
        context.clip();
        const shade = context.createRadialGradient(cx - r * 0.32, cy - r * 0.34, r * 0.2, cx + r * 0.3, cy + r * 0.25, r * 1.25);
        shade.addColorStop(0, 'rgba(0,0,0,0)');
        shade.addColorStop(0.72, 'rgba(0,0,0,0.1)');
        shade.addColorStop(1, 'rgba(0,0,0,0.44)');
        context.fillStyle = shade;
        context.fillRect(cx - r, cy - r, r * 2, r * 2);
        context.restore();
        return view;
      };

      const draw = () => {
        context.clearRect(0, 0, width, height);
        const cx = width * current.x;
        const cy = height * current.y;
        const r = Math.min(width, height) * 0.37 * current.scale;

        drawStars(current.stars);
        const glow = context.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 1.7);
        glow.addColorStop(0, css(tint, 0.16));
        glow.addColorStop(0.6, css(tint, 0.05));
        glow.addColorStop(1, css(tint, 0));
        context.fillStyle = glow;
        context.fillRect(0, 0, width, height);

        if (current.ground > 0.01) drawGround(cx, cy, r, current.ground);
        const view = drawGlobe(cx, cy, r, yaw, pitch);

        // Orbit rings.
        const ringCount = Math.round(current.rings);
        for (let index = 0; index < ringCount; index++) {
          const radius = r * (1.24 + index * 0.14);
          context.strokeStyle = css(index === 1 ? accent : tint, index === 1 ? 0.3 : 0.18);
          context.lineWidth = 0.7;
          context.beginPath();
          context.ellipse(cx, cy, radius, radius * (0.36 + index * 0.05), -0.32 + index * 0.52, 0, TAU);
          context.stroke();
        }

        // Three representative orbit tracks.
        for (let index = 0; index < tracks.length; index++) {
          const points = tracks[index];
          context.strokeStyle = css(index === 1 ? accent : secondary, 0.22);
          context.lineWidth = 0.6;
          context.beginPath();
          let drawing = false;
          for (const point of points) {
            if (rotatedZ(point, view) >= 0) {
              const [x, y] = project(point, view);
              if (drawing) context.lineTo(x, y);
              else {context.moveTo(x, y); drawing = true;}
            } else {
              drawing = false;
            }
          }
          context.stroke();
        }

        // Satellite points.
        context.beginPath();
        for (const point of cloud) {
          if (rotatedZ(point, view) < 0) continue;
          const [x, y] = project(point, view);
          context.rect(x - current.point / 2, y - current.point / 2, current.point, current.point);
        }
        context.fillStyle = css(mixRgb(surface, tint, 0.35), 0.8);
        context.fill();

        // Signal arcs from the station to a few satellites.
        const station = geo.location;
        if (current.arc > 0.02 && station) {
          const [sx, sy, sz] = surfacePosition(station.latitude, station.longitude, 1.01);
          const startPoint = {x: sx, y: sy, z: sz};
          if (rotatedZ(startPoint, view) >= 0) {
            const [ax, ay] = project(startPoint, view);
            const picks = [0.18, 0.46, 0.76].map(fraction => cloud[Math.floor(cloud.length * fraction)]).filter(Boolean);
            picks.forEach((target, index) => {
              if (!target || rotatedZ(target, view) < 0) return;
              const [bx, by] = project(target, view);
              const mx = (ax + bx) / 2 + (by - ay) * 0.22;
              const my = (ay + by) / 2 - (bx - ax) * 0.22;
              context.strokeStyle = css(index === 1 ? accent : tint, 0.34 * current.arc);
              context.lineWidth = 0.65;
              context.setLineDash([3, 4]);
              context.beginPath();
              context.moveTo(ax, ay);
              context.quadraticCurveTo(mx, my, bx, by);
              context.stroke();
              context.setLineDash([]);
              const pulse = (elapsed * 0.22 + index / 3) % 1;
              const px = (1 - pulse) * (1 - pulse) * ax + 2 * (1 - pulse) * pulse * mx + pulse * pulse * bx;
              const py = (1 - pulse) * (1 - pulse) * ay + 2 * (1 - pulse) * pulse * my + pulse * pulse * by;
              context.fillStyle = css(surface, 0.9 * current.arc);
              context.beginPath();
              context.arc(px, py, 1.4, 0, TAU);
              context.fill();
            });
          }
        }

        // Radar sweep.
        if (current.scan > 0.02) {
          context.save();
          context.translate(cx, cy);
          context.rotate(elapsed * 0.28);
          context.fillStyle = css(tint, 0.06 * current.scan);
          context.beginPath();
          context.moveTo(0, 0);
          context.arc(0, 0, r * 1.05, -0.5, 0);
          context.closePath();
          context.fill();
          context.strokeStyle = css(tint, 0.4 * current.scan);
          context.lineWidth = 0.6;
          context.beginPath();
          context.moveTo(0, 0);
          context.lineTo(r * 1.05, 0);
          context.stroke();
          context.restore();
          context.strokeStyle = css(tint, 0.16 * current.scan);
          context.lineWidth = 0.55;
          context.setLineDash([2, 8]);
          context.lineDashOffset = -elapsed * 14;
          for (const fraction of [0.32, 0.58, 0.82]) {
            context.beginPath();
            context.arc(cx, cy, r * fraction, 0, TAU);
            context.stroke();
          }
          context.setLineDash([]);
        }

        // Observer marker.
        if (station) {
          const [sx, sy, sz] = surfacePosition(station.latitude, station.longitude, 1.012);
          const point = {x: sx, y: sy, z: sz};
          if (rotatedZ(point, view) >= 0) {
            const [x, y] = project(point, view);
            context.fillStyle = css(accent, 0.95);
            context.beginPath();
            context.arc(x, y, 2, 0, TAU);
            context.fill();
          }
        }
      };

      let lastCloudUpdate = performance.now();
      const loop = () => {
        frame = requestAnimationFrame(loop);
        if (document.visibilityState === 'hidden') return;
        const now = performance.now();
        if (now - last < (reduced.matches ? 100 : 40)) return;
        const delta = Math.min((now - last) / 1000, 0.1);
        last = now;
        elapsed += delta;
        if (now - lastCloudUpdate >= 500 && displayRecords.length) {
          lastCloudUpdate = now;
          cloud = buildCloud(liveBase + (now - clockStart) * LIVE_TIME_SCALE);
        }
        if (!reduced.matches) yaw += delta * current.spin;
        const target = styles[props.mode];
        const ease = reduced.matches ? 1 : 1 - Math.exp(-delta * 3.2);
        for (const key of ACT_KEYS) current[key] += (target[key] - current[key]) * ease;
        const targetTint = actTint(props.act, primary, secondary, accent);
        tint = mixRgb(tint, targetTint, reduced.matches ? 1 : ease);
        draw();
      };

      state.value = 'ready';
      frame = requestAnimationFrame(loop);

      onCleanup(() => {
        cancelAnimationFrame(frame);
        observer.disconnect();
        canvas.remove();
      });
    }, {immediate: true});
  });
  return () => {
    return <div ref={host} class="pitch-scene" data-state={state.value} aria-hidden="true">
      {state.value === 'fallback' && <div class="pitch-scene-fallback"><i/><i/><i/></div>}
    </div>;
  };
}, {name: 'PitchScene', props: ['mode', 'act']});
