import {
  BoxGeometry, BufferGeometry, CylinderGeometry, Euler, ExtrudeGeometry, Group, InstancedMesh,
  Matrix4, MeshStandardMaterial, PlaneGeometry, Quaternion, Shape, TorusGeometry, Vector3,
} from 'three';
import {machinedFinish, pcbFinish, plateFinish} from './receiver-finishes';

const halfTurn = Math.PI / 2;
const moduleIds = ['structure', 'power', 'compute', 'dsp', 'sampling', 'rf', 'aperture'];

function metal(color: string, metalness = 0.68, roughness = 0.34) {
  return new MeshStandardMaterial({color, metalness, roughness});
}

function outline(width: number, depth: number, cut: number, bevel: number) {
  const x = width / 2 - bevel, z = depth / 2 - bevel;
  const shape = new Shape();
  shape.moveTo(-x + cut, -z);
  shape.lineTo(x - cut, -z);
  shape.lineTo(x, -z + cut);
  shape.lineTo(x, z - cut);
  shape.lineTo(x - cut, z);
  shape.lineTo(-x + cut, z);
  shape.lineTo(-x, z - cut);
  shape.lineTo(-x, -z + cut);
  shape.closePath();
  return shape;
}

// A recess can be milled through the blank to form a continuous bevelled bezel.
function blank(width: number, depth: number, height: number, cut: number, bevel: number, aperture?: Shape) {
  const shape = outline(width, depth, cut, bevel);
  if (aperture) shape.holes.push(aperture);
  const geometry = new ExtrudeGeometry(shape, {
    depth: height - 2 * bevel, bevelEnabled: true, bevelSegments: 1,
    bevelThickness: bevel, bevelSize: bevel, curveSegments: 1,
  });
  geometry.rotateX(-halfTurn);
  geometry.translate(0, bevel, 0);
  return geometry;
}

function createTools() {
  return {
    box: new BoxGeometry(1, 1, 1),
    cylinder: new CylinderGeometry(0.5, 0.5, 1, 20),
    hex: new CylinderGeometry(0.5, 0.5, 1, 6),
    ring: new TorusGeometry(0.37, 0.12, 8, 24),
    plane: new PlaneGeometry(1, 1),
    carrier: blank(5.26, 3.39, 0.10, 0.21, 0.015),
    gasket: blank(5.16, 3.32, 0.055, 0.15, 0.012),
    cheek: blank(0.42, 0.62, 0.30, 0.09, 0.025),
    foot: blank(0.88, 1.19, 0.15, 0.20, 0.032),
    fascia: blank(5.04, 0.32, 0.434, 0.10, 0.012),
    board: blank(4.98, 3.06, 0.038, 0.1, 0.007),
    panel: blank(5.55, 3.73, 0.14, 0.27, 0.028),
    bezel: blank(5.54, 3.72, 0.087, 0.27, 0.012, outline(4.91, 3.01, 0.075, 0)),
    mask: blank(5.00, 3.18, 0.055, 0.10, 0.01),
    shield: blank(1.32, 1.03, 0.155, 0.10, 0.022),
    tile: blank(1.16, 0.91, 0.032, 0.027, 0.005),
    patch: blank(0.139, 0.157, 0.006, 0.017, 0.0015, outline(0.069, 0.074, 0.014, 0)),
    frame: metal('#53626b', 0.76),
    brushed: machinedFinish(),
    dark: metal('#29343e', 0.67, 0.36),
    recess: metal('#121a20', 0.2, 0.56),
    boardEdge: metal('#355546', 0.28, 0.55),
    steel: metal('#c1cbd0', 0.83, 0.31),
    nickel: metal('#9c9b92', 0.78, 0.31),
    silicon: metal('#262a31', 0.2, 0.59),
    ceramic: metal('#403930', 0.32, 0.49),
    gold: metal('#e5ba70', 0.73, 0.36),
    copper: metal('#b16f43', 0.70, 0.32),
    laminate: metal('#4b453d', 0.23, 0.49),
    foil: metal('#b4915f', 0.84, 0.38),
    navy: metal('#253c46', 0.55, 0.46),
    index: metal('#f1ac54', 0.29, 0.40),
  };
}
type Tools = ReturnType<typeof createTools>;

// Batch repeated parts by geometry and finish inside each pickable module.
class ModuleParts {
  private batches = new Map<BufferGeometry, Map<MeshStandardMaterial, Matrix4[]>>();
  private pos = new Vector3();
  private scale = new Vector3();
  private rotation = new Quaternion();
  private euler = new Euler();

  constructor(readonly kit: Tools) {}

  part(geometry: BufferGeometry, finish: MeshStandardMaterial, x: number, y: number, z: number,
    width = 1, height = 1, depth = 1, rx = 0, ry = 0, rz = 0) {
    let materials = this.batches.get(geometry);
    if (!materials) this.batches.set(geometry, materials = new Map());
    let matrices = materials.get(finish);
    if (!matrices) materials.set(finish, matrices = []);
    matrices.push(new Matrix4().compose(this.pos.set(x, y, z),
      this.rotation.setFromEuler(this.euler.set(rx, ry, rz)), this.scale.set(width, height, depth)));
  }

  box(finish: MeshStandardMaterial, x: number, y: number, z: number, w: number, h: number, d: number) {
    this.part(this.kit.box, finish, x, y, z, w, h, d);
  }

  screw(x: number, y: number, z: number, size = 0.11) {
    const k = this.kit;
    this.part(k.cylinder, k.recess, x, y, z, size * 1.28, 0.009, size * 1.28);
    this.part(k.cylinder, k.steel, x, y + 0.006, z, size, 0.013, size);
    this.part(k.hex, k.recess, x, y + 0.014, z, size * 0.5, 0.004, size * 0.5);
  }

  finish(name: string) {
    const group = new Group();
    group.name = name;
    for (const [geometry, materials] of this.batches) {
      for (const [material, matrices] of materials) {
        const mesh = new InstancedMesh(geometry, material, matrices.length);
        matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
        mesh.instanceMatrix.needsUpdate = true;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      }
    }
    return group;
  }
}

function coax(p: ModuleParts, x: number, radius: number, finish: MeshStandardMaterial) {
  const k = p.kit;
  p.part(k.hex, k.nickel, x, 0.238, 1.756, radius * 2.32, 0.094, radius * 2.32, halfTurn);
  p.part(k.cylinder, k.recess, x, 0.238, 1.803, radius * 1.72, 0.062, radius * 1.72, halfTurn);
  p.part(k.ring, finish, x, 0.238, 1.829, radius * 2.14, radius * 2.14, 0.30);
  p.part(k.cylinder, k.gold, x, 0.238, 1.848, radius * 0.34, 0.04, radius * 0.34, halfTurn);
}

function panelBolt(p: ModuleParts, x: number, y: number, z: number) {
  const k = p.kit;
  p.part(k.cylinder, k.steel, x, y, z, 0.089, 0.018, 0.089, halfTurn);
  p.part(k.hex, k.recess, x, y, z + 0.010, 0.040, 0.005, 0.040, halfTurn);
}

function frontPanel(p: ModuleParts, level: number) {
  const k = p.kit;
  const frontY = 0.014;
  p.part(k.fascia, level === 5 ? k.navy : k.dark, 0, frontY, 1.52);
  // A three-section louvred opening lines up vertically when the modules are mated.
  if (level >= 2 && level <= 4) {
    const count = level === 3 ? 12 : 10;
    const center = 1.30, width = count * 0.13;
    p.box(k.recess, center, 0.23, 1.682, width + 0.12, 0.405, 0.017);
    for (let i = 0; i < count; i++) {
      p.part(k.box, k.navy, center + (i - (count - 1) / 2) * 0.13, 0.230, 1.712,
        0.057, 0.372, 0.092, 0, 0, -0.30);
    }
  }
  if (level === 0) {
    p.box(k.brushed, 0, 0.190, 1.690, 4.55, 0.079, 0.046);
    p.box(k.silicon, 0, 0.25, 1.693, 3.94, 0.033, 0.048);
  } else if (level === 1) {
    coax(p, -1.90, 0.144, k.steel);
    p.box(k.steel, -0.92, 0.221, 1.709, 0.68, 0.265, 0.088);
    p.box(k.recess, -0.92, 0.223, 1.761, 0.55, 0.173, 0.03);
    for (let i = 0; i < 8; i++) p.box(k.nickel, -1.12 + i * 0.057, 0.175, 1.779, 0.023, 0.026, 0.013);
    p.part(k.plane, plateFinish('DC IN    /    DATA', 'J1'), 0.81, 0.226, 1.688, 1.50, 0.146);
  } else if (level === 2) {
    p.box(k.navy, -1.08, 0.25, 1.692, 2.10, 0.085, 0.055);
    p.box(k.recess, -1.08, 0.258, 1.722, 1.85, 0.033, 0.012);
  } else if (level === 3) {
    p.box(k.recess, -1.11, 0.229, 1.699, 2.39, 0.362, 0.065);
    p.part(k.plane, plateFinish('LEOPNT  RX-07', 'KU SERIES', true), -1.11, 0.231, 1.735, 2.31, 0.295);
    panelBolt(p, -2.19, 0.369, 1.736);
    panelBolt(p, -0.03, 0.090, 1.736);
  } else if (level === 4) {
    for (let i = 0; i < 3; i++) {
      p.box(k.recess, -1.78 + i * 0.2, 0.227, 1.69, 0.124, 0.092, 0.036);
      p.box(i === 0 ? k.index : k.navy, -1.78 + i * 0.2, 0.228, 1.714, 0.081, 0.049, 0.016);
    }
  } else if (level === 5) {
    p.box(k.recess, -0.92, 0.228, 1.709, 2.53, 0.368, 0.076);
    for (let i = 0; i < 3; i++) coax(p, -1.7 + i * 0.64, 0.124, k.gold);
    p.part(k.plane, plateFinish('RF INPUT', 'J2-J4'), 1.28, 0.22, 1.686, 1.55, 0.17);
  } else {
    p.box(k.recess, 0, 0.178, 1.704, 3.75, 0.061, 0.065);
    for (const x of [-2.09, 2.09]) {
      p.box(k.nickel, x, 0.206, 1.706, 0.199, 0.239, 0.095);
      p.box(k.dark, x, 0.205, 1.762, 0.117, 0.096, 0.013);
    }
  }
}

function enclosure(p: ModuleParts, level: number) {
  const k = p.kit;
  p.part(k.gasket, k.recess, 0, level === 0 ? 0.077 : 0, 0);
  p.part(k.carrier, k.dark, 0, 0.069, 0);
  for (const side of [-1, 1]) {
    p.box(k.dark, side * 2.54, 0.228, 0, 0.19, 0.442, 3.12);
    for (const end of [-1, 1]) {
      if (level === 0) {
        p.part(k.foot, k.brushed, side * 2.35, 0.015, end * 1.30);
        p.part(k.cylinder, k.recess, side * 2.54, 0.169, end * 1.68, 0.18, 0.008, 0.18);
        p.box(k.recess, side * 2.34, 0.013, end * 1.32, 0.64, 0.026, 0.80);
      }
      if (level === 0 || level === 6) {
        p.part(k.cheek, k.frame, side * 2.50, 0.12, end * 1.48, 1.18, 1, 0.94);
      } else {
        p.part(k.cheek, k.navy, side * 2.47, 0.003, end * 1.43, 0.86, 1.51, 0.84);
        p.screw(side * 2.47, 0.44, end * 1.43, 0.102);
      }
    }
    // Aligned fins form a single long milled heat exchanger across the assembled sidewall.
    const fins = level === 0 || level === 6 ? 14 : 18;
    for (let i = 0; i < fins; i++) {
      p.box(k.frame, side * 2.665, 0.23, (i - (fins - 1) / 2) * 0.132,
        0.24, level === 0 || level === 6 ? 0.22 : 0.452, 0.059);
    }
  }
  p.box(k.dark, 0, 0.241, -1.628, 4.99, 0.382, 0.17);
  frontPanel(p, level);
}

function circuitBoard(p: ModuleParts, level: number) {
  const k = p.kit;
  p.part(k.board, k.boardEdge, 0, 0.17, 0);
  p.part(k.plane, pcbFinish(level), 0, 0.21, 0, 4.78, 2.93, 1, -halfTurn);
  for (const x of [-2.32, 2.32]) {
    for (const z of [-1.36, 1.36]) p.screw(x, 0.215, z, 0.10);
  }
  // Edge socket pairs, exposed gold contacts and discrete passives.
  for (const z of [-1.29, 1.29]) {
    p.box(k.silicon, 0.5, 0.254, z, 1.50, 0.084, 0.13);
    for (let i = 0; i < 30; i++) p.box(k.gold, -0.18 + 0.047 * i, 0.293, z, 0.019, 0.012, 0.08);
  }
  for (let i = 0; i < 22; i++) {
    const x = -2.04 + (i % 11) * 0.38;
    const z = i < 11 ? -1.06 : 1.06;
    p.box(k.nickel, x, 0.227, z, 0.135, 0.028, 0.059);
    p.box(i % 3 ? k.ceramic : k.silicon, x, 0.239, z, 0.087, 0.026, 0.061);
  }
}

function chip(p: ModuleParts, x: number, z: number, w: number, d: number) {
  const k = p.kit;
  p.box(k.recess, x, 0.224, z, w + 0.04, 0.027, d + 0.04);
  p.box(k.silicon, x, 0.272, z, w, 0.074, d);
  for (let i = 0; i < 8; i++) {
    for (const side of [-1, 1]) {
      p.box(k.nickel, x + (i - 3.5) * w / 9, 0.236, z + side * d / 2, w * 0.043, 0.027, 0.088);
    }
  }
  p.part(k.cylinder, k.nickel, x - 0.35 * w, 0.311, z + 0.29 * d, 0.042, 0.005, 0.042);
}

function heatsink(p: ModuleParts, x: number, z: number, w: number, d: number, copper: boolean) {
  const k = p.kit;
  p.box(k.silicon, x, 0.242, z, w + 0.13, 0.068, d + 0.13);
  p.box(copper ? k.copper : k.brushed, x, 0.298, z, w, 0.057, d);
  const count = Math.round(w * 11);
  for (let i = 0; i < count; i++) {
    p.box(copper ? k.copper : k.frame, x + ((i + 0.5) / count - 0.5) * w,
      0.38, z, w * 0.44 / count, 0.11, d - 0.028);
  }
}

function structure(p: ModuleParts) {
  const k = p.kit;
  p.box(k.brushed, 0, 0.188, 0, 4.95, 0.054, 3.05);
  // Routed heat-spreader pockets and reinforcing webs.
  for (let i = 0; i < 5; i++) {
    for (const z of [-0.73, 0.73]) {
      const x = (i - 2) * 0.92;
      p.box(k.frame, x, 0.222, z, 0.79, 0.018, 1.17);
      for (let j = 0; j < 4; j++) p.box(k.brushed, x, 0.269, z + (j - 1.5) * 0.23, 0.81, 0.082, 0.054);
    }
  }
  for (const x of [-2.27, 2.27]) {
    for (const z of [-1.27, 1.27]) {
      p.part(k.hex, k.gold, x, 0.299, z, 0.19, 0.17, 0.19);
      p.part(k.cylinder, k.recess, x, 0.386, z, 0.083, 0.008, 0.083);
    }
  }
}

function power(p: ModuleParts) {
  const k = p.kit;
  for (let i = 0; i < 3; i++) {
    const x = -1.65 + i * 0.70;
    p.part(k.ring, k.copper, x, 0.325, -0.30, 0.61, 0.61, 0.78, halfTurn);
    for (let j = 0; j < 12; j++) {
      const angle = j * Math.PI / 6;
      p.part(k.box, k.ceramic, x + 0.224 * Math.cos(angle), 0.329,
        -0.3 + 0.224 * Math.sin(angle), 0.16, 0.13, 0.025, 0, -angle);
    }
  }
  for (let i = 0; i < 8; i++) {
    const x = -1.87 + i * 0.31;
    p.part(k.cylinder, k.silicon, x, 0.31, 0.64, 0.236, 0.18, 0.236);
    p.part(k.cylinder, k.brushed, x, 0.402, 0.64, 0.209, 0.015, 0.209);
    p.box(k.frame, x, 0.411, 0.64, 0.16, 0.004, 0.014);
  }
  p.part(k.shield, k.nickel, 1.34, 0.225, -0.11);
  p.part(k.plane, plateFinish('OCXO', 'TIMING', true), 1.34, 0.382, -0.11, 0.96, 0.17, 1, -halfTurn);
}

function digital(p: ModuleParts, level: number) {
  if (level === 2) {
    heatsink(p, -1.24, -0.11, 1.35, 1.38, false);
    heatsink(p, 0.2, -0.35, 0.91, 0.86, true);
    for (let i = 0; i < 4; i++) chip(p, 1.14 + i % 2 * 0.65, -0.53 + Math.floor(i / 2) * 0.90, 0.49, 0.67);
  } else if (level === 3) {
    heatsink(p, -0.49, 0, 1.91, 1.56, true);
    for (let i = 0; i < 3; i++) {
      chip(p, 1.53, (i - 1) * 0.62, 0.87, 0.35);
      chip(p, -1.96, (i - 1) * 0.63, 0.38, 0.36);
    }
  } else {
    for (let i = 0; i < 24; i++) chip(p, (i % 8 - 3.5) * 0.565, (Math.floor(i / 8) - 1) * 0.65, 0.34, 0.37);
  }
}

function radio(p: ModuleParts) {
  const k = p.kit;
  for (let i = 0; i < 6; i++) {
    const x = (i % 3 - 1) * 1.46, z = (Math.floor(i / 3) - 0.5) * 1.11;
    p.part(k.shield, k.nickel, x, 0.232, z);
    p.box(k.brushed, x, 0.391, z, 1.04, 0.014, 0.73);
    for (const side of [-1, 1]) {
      p.box(k.recess, x, 0.4, z + side * 0.29, 0.67, 0.005, 0.014);
      p.screw(x + side * 0.53, 0.386, z + side * 0.36, 0.062);
    }
  }
}

function aperture(p: ModuleParts) {
  const k = p.kit;
  p.part(k.panel, k.brushed, 0, 0.220, 0);
  p.part(k.mask, k.recess, 0, 0.344, 0);
  p.part(k.bezel, k.navy, 0, 0.359, 0);
  for (let tileZ = 0; tileZ < 3; tileZ++) {
    for (let tileX = 0; tileX < 4; tileX++) {
      const x = (tileX - 1.5) * 1.202, z = (tileZ - 1) * 0.948;
      p.part(k.tile, k.laminate, x, 0.390, z);
      p.box(k.copper, x, 0.423, z + 0.431, 1.09, 0.002, 0.009);
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 6; col++) {
          const px = x + (col - 2.5) * 0.181, pz = z + (row - 1.5) * 0.209;
          p.part(k.patch, k.foil, px, 0.423, pz, 1, 1, 1, 0, tileX % 2 * halfTurn);
          p.box(k.copper, px, 0.424, pz, 0.014, 0.002, 0.204);
          p.box(k.nickel, px, 0.425, pz, 0.032, 0.002, 0.039);
        }
      }
    }
  }
  p.part(k.plane, plateFinish('LEOPNT', 'APERTURE   /   06'), -0.74, 0.448, 1.676, 2.23, 0.207, 1, -halfTurn);
  for (let i = 0; i < 14; i++) {
    p.box(k.nickel, 1.36 + i * 0.039, 0.448, 1.68, i % 3 ? 0.014 : 0.027, 0.003, 0.112);
  }
  for (const x of [-2.59, 2.59]) {
    for (const z of [-1.42, 0, 1.42]) p.screw(x, 0.444, z, 0.139);
    for (const z of [-0.80, 0.80]) p.box(k.nickel, x, 0.449, z, 0.09, 0.004, 0.71);
  }
  for (const x of [-2.30, 2.30]) {
    for (const z of [-1.63, 1.63]) p.screw(x, 0.444, z, 0.113);
  }
}

export function createReceiverModel(): Group[] {
  const kit = createTools();
  return moduleIds.map((id, level) => {
    const parts = new ModuleParts(kit);
    enclosure(parts, level);
    if (level > 0 && level < 6) circuitBoard(parts, level);
    if (level === 0) structure(parts);
    else if (level === 1) power(parts);
    else if (level <= 4) digital(parts, level);
    else if (level === 5) radio(parts);
    else aperture(parts);
    return parts.finish(id);
  });
}
