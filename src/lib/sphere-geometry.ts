export type Vec = { x: number; y: number; z: number };
export type Ring = Vec[];
export type Point2 = [number, number];

export type View = {
  cx: number;
  cy: number;
  r: number;
  sinY: number;
  cosY: number;
  sinP: number;
  cosP: number;
  width: number;
  height: number;
};

const HORIZON_EPS = 1e-6;
// Roughly 3 degrees per arc segment, enough to look smooth at any zoom.
const ARC_STEP = Math.PI / 60;

export function rotatedZ(point: Vec, view: View) {
  const z1 = -point.x * view.sinY + point.z * view.cosY;
  return point.y * view.sinP + z1 * view.cosP;
}

export function project(point: Vec, view: View): Point2 {
  const x1 = point.x * view.cosY + point.z * view.sinY;
  const z1 = -point.x * view.sinY + point.z * view.cosY;
  const y2 = point.y * view.cosP - z1 * view.sinP;
  return [view.cx + x1 * view.r, view.cy - y2 * view.r];
}

// Clip a sphere polygon to the visible hemisphere (rotatedZ >= 0). The result
// keeps 3D points so the horizon cap can follow the limb instead of a chord.
function clipRing3(ring: Ring, view: View): Vec[] {
  const out: Vec[] = [];
  for (let index = 0; index < ring.length; index++) {
    const a = ring[index];
    const b = ring[(index + 1) % ring.length];
    const az = rotatedZ(a, view);
    const bz = rotatedZ(b, view);
    const aIn = az >= 0;
    const bIn = bz >= 0;
    if (aIn) out.push(a);
    if (aIn !== bIn) {
      const t = az / (az - bz);
      out.push({
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t,
      });
    }
  }
  return out;
}

function onHorizon(point: Vec, view: View) {
  return Math.abs(rotatedZ(point, view)) < HORIZON_EPS;
}

function signedArea(points: Point2[]) {
  let area = 0;
  for (let index = 0; index < points.length; index++) {
    const [x1, y1] = points[index];
    const [x2, y2] = points[(index + 1) % points.length];
    area += x1 * y2 - x2 * y1;
  }
  return area / 2;
}

// Short great-circle arc between two points that both sit on the horizon.
function arcPoints(from: Vec, to: Vec, view: View): Point2[] {
  const dot = Math.max(-1, Math.min(1, from.x * to.x + from.y * to.y + from.z * to.z));
  const angle = Math.acos(dot);
  const segments = Math.max(2, Math.ceil(angle / ARC_STEP));
  const sin = Math.sin(angle);
  const points: Point2[] = [];
  for (let index = 0; index <= segments; index++) {
    const t = index / segments;
    let x: number;
    let y: number;
    let z: number;
    if (sin < 1e-6) {
      x = from.x;
      y = from.y;
      z = from.z;
    } else {
      const wa = Math.sin((1 - t) * angle) / sin;
      const wb = Math.sin(t * angle) / sin;
      x = wa * from.x + wb * to.x;
      y = wa * from.y + wb * to.y;
      z = wa * from.z + wb * to.z;
      const length = Math.hypot(x, y, z) || 1;
      x /= length;
      y /= length;
      z /= length;
    }
    points.push(project({ x, y, z }, view));
  }
  return points;
}

// Append one land ring to a Path2D. Partial rings are capped along the limb,
// choosing the arc that keeps the polygon's winding (the other arc would fill
// the complement of the visible land).
export function traceRing(path: Path2D, ring: Ring, view: View) {
  const clipped = clipRing3(ring, view);
  if (clipped.length < 3) return;

  const projected = clipped.map(point => project(point, view));
  const base = signedArea(projected);
  if (Math.abs(base) < 1e-3) return;
  const winding = Math.sign(base);

  const outline: Point2[] = [];
  for (let index = 0; index < clipped.length; index++) {
    const a3 = clipped[index];
    const b3 = clipped[(index + 1) % clipped.length];
    const a = projected[index];
    const b = projected[(index + 1) % projected.length];
    outline.push(a);

    if (!onHorizon(a3, view) || !onHorizon(b3, view)) continue;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    if (dx * dx + dy * dy < 4) continue;

    const rest = projected.slice(index + 1);
    const short = arcPoints(a3, b3, view);
    const candidate = outline.concat(short.slice(1), rest);
    const arc = Math.sign(signedArea(candidate)) === winding
      ? short
      : arcPoints(b3, a3, view).reverse();
    for (let point = 1; point < arc.length; point++) outline.push(arc[point]);
  }

  while (outline.length > 1) {
    const last = outline[outline.length - 1];
    if (Math.abs(last[0] - outline[0][0]) < 0.01 && Math.abs(last[1] - outline[0][1]) < 0.01) {
      outline.pop();
    } else {
      break;
    }
  }

  path.moveTo(outline[0][0], outline[0][1]);
  for (let index = 1; index < outline.length; index++) path.lineTo(outline[index][0], outline[index][1]);
  path.closePath();
}
