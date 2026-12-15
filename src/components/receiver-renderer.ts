import * as THREE from 'three';
import {createReceiverModel} from './receiver-model';

type ReceiverOptions = {
  exploded: boolean;
  isolated: boolean;
  selected: number;
  onSelect: (index: number) => void;
  onUnavailable: () => void;
};

const ASSEMBLED_PITCH = 0.48;
const EXPLODED_PITCH = 1.36;
const HOME_AZIMUTH = 0.57;
const HOME_ELEVATION = 0.50;
const clamp = THREE.MathUtils.clamp;

function createStudioEnvironment(renderer: THREE.WebGLRenderer) {
  const studio = new THREE.Scene();
  studio.background = new THREE.Color('#444a54');
  const panel = new THREE.PlaneGeometry(1, 1);
  function softbox(x: number, y: number, z: number, width: number, height: number, color: string, intensity: number, tilt: number) {
    const material = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity), toneMapped: false,
    });
    const card = new THREE.Mesh(panel, material);
    card.position.set(x, y, z);
    card.scale.set(width, height, 1);
    card.lookAt(0, 0, 0);
    card.rotateZ(tilt);
    studio.add(card);
  }
  // Large overhead silk, silver bounce and tall strip boxes reflected in the machined edges.
  softbox(-4, 6, -5, 8, 5, '#fff3da', 5.7, -0.36);
  softbox(-4.3, -2.8, 6, 3.2, 7.0, '#e4eeff', 3.1, -0.32);
  softbox(5.2, -1.8, -5.5, 1.8, 8.2, '#dcecff', 5.2, 0.26);
  softbox(2, 7, 3.5, 2.0, 7.0, '#ffffff', 4.3, 0.51);
  softbox(4.8, 1.4, 5.5, 5.0, 3.1, '#dee6ed', 1.65, 0.02);
  const generator = new THREE.PMREMGenerator(renderer);
  try {
    return generator.fromScene(studio);
  } finally {
    releaseScene(studio);
    generator.dispose();
  }
}

function createSelectionMarker() {
  const points: number[] = [];
  for (const xSide of [-1, 1]) {
    for (const zSide of [-1, 1]) {
      const x = xSide * 2.88;
      const z = zSide * 1.98;
      points.push(x - xSide * 0.23, 0, z, x, 0, z);
      points.push(x, 0, z, x, 0, z - zSide * 0.23);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  return new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
    color: 0xffdb89, transparent: true, opacity: 0.85, toneMapped: false,
  }));
}

function createContactShadow() {
  const surface = document.createElement('canvas');
  surface.width = surface.height = 256;
  const context = surface.getContext('2d')!;
  const shadow = context.createRadialGradient(128, 128, 12, 128, 128, 126);
  shadow.addColorStop(0, 'rgba(0,0,0,.72)');
  shadow.addColorStop(0.5, 'rgba(0,0,0,.49)');
  shadow.addColorStop(0.78, 'rgba(0,0,0,.18)');
  shadow.addColorStop(1, 'rgba(0,0,0,0)');
  context.fillStyle = shadow;
  context.fillRect(0, 0, 256, 256);
  const material = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(surface), transparent: true, depthWrite: false, toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(8.9, 6.8), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.027;
  return mesh;
}

function releaseScene(scene: THREE.Scene) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  scene.traverse(object => {
    if (object instanceof THREE.InstancedMesh) object.dispose();
    if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
      geometries.add(object.geometry);
      const used = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of used) materials.add(material);
    }
    if (object instanceof THREE.DirectionalLight) object.shadow.dispose();
  });
  for (const material of materials) {
    for (const property of Object.values(material)) {
      if (property instanceof THREE.Texture) textures.add(property);
    }
    material.dispose();
  }
  for (const texture of textures) texture.dispose();
  for (const geometry of geometries) geometry.dispose();
}

export function createReceiverRenderer(canvas: HTMLCanvasElement, options: ReceiverOptions) {
  const renderer = new THREE.WebGLRenderer({
    canvas, alpha: true, antialias: true, powerPreference: 'high-performance',
  });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 110);
  let environment: THREE.WebGLRenderTarget | undefined;
  let layers: THREE.Group[];
  try {
    environment = createStudioEnvironment(renderer);
    scene.environment = environment.texture;
    scene.environmentIntensity = 0.84;
    layers = createReceiverModel();
    scene.add(...layers);
  } catch (error) {
    environment?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    throw error;
  }

  const key = new THREE.DirectionalLight(0xfff1df, 1.40);
  key.position.set(-6, 13, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, {left: -9, right: 9, top: 12, bottom: -7, near: 0.5, far: 35});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.00027;
  key.shadow.normalBias = 0.018;
  key.shadow.radius = 3;
  const rim = new THREE.DirectionalLight(0xcde1ff, 0.90);
  rim.position.set(5, 6, -5);
  const frontBounce = new THREE.PointLight(0xffecdb, 38);
  frontBounce.position.set(-3.9, 5.6, 5.1);
  scene.add(key, rim, frontBounce, new THREE.HemisphereLight(0xe3f0ff, 0x737779, 0.21));
  for (const layer of layers) {
    layer.traverse(object => {
      if (object instanceof THREE.Mesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
  }
  scene.add(createContactShadow());
  const marker = createSelectionMarker();
  scene.add(marker);

  let selected = options.selected;
  let isolated = options.isolated;
  let azimuth = HOME_AZIMUTH;
  let elevation = HOME_ELEVATION;
  let zoom = 1;
  let pitch = options.exploded ? EXPLODED_PITCH : ASSEMBLED_PITCH;
  let targetPitch = pitch;
  let startPitch = pitch;
  let animationStart = 0;
  let frame = 0;
  let disposed = false;
  let pointer: {id: number; x: number; y: number; azimuth: number; elevation: number; dragged: boolean} | undefined;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const direction = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const target = new THREE.Vector3();
  const corner = new THREE.Vector3();

  function invalidate() {
    if (!disposed && !frame) frame = requestAnimationFrame(draw);
  }

  function frameCamera() {
    const height = isolated ? 0.46 : (layers.length - 1) * pitch + 0.46;
    const angle = clamp(elevation + (isolated ? 0.22 : 0), 0.09, 1.4);
    target.set(0, height * 0.49, 0);
    direction.set(Math.sin(azimuth) * Math.cos(angle), Math.sin(angle), Math.cos(azimuth) * Math.cos(angle));
    right.set(Math.cos(azimuth), 0, -Math.sin(azimuth));
    up.crossVectors(direction, right);
    const tanFov = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    let distance = 0;
    // Fit the actual projected body in both axes, including portrait and ultrawide stages.
    for (const x of [-2.9, 2.9]) {
      for (const z of [-2.05, 2.05]) {
        for (const y of [0, height]) {
          corner.set(x, y, z).sub(target);
          const widthDistance = Math.abs(corner.dot(right)) / (tanFov * camera.aspect * 0.90);
          const heightDistance = Math.abs(corner.dot(up)) / (tanFov * 0.91);
          distance = Math.max(distance, corner.dot(direction) + Math.max(widthDistance, heightDistance));
        }
      }
    }
    // Follow the selected module as the user magnifies an exploded assembly.
    if (!isolated && selected >= 0 && selected < layers.length && zoom > 1) {
      const separation = (pitch - ASSEMBLED_PITCH) / (EXPLODED_PITCH - ASSEMBLED_PITCH);
      const focus = separation * (1 - 1 / zoom);
      target.y = THREE.MathUtils.lerp(target.y, selected * pitch + 0.22, focus);
    }
    // Lens zoom preserves the near plane and perspective when inspecting a component up close.
    camera.position.copy(target).addScaledVector(direction, distance);
    camera.lookAt(target);
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
  }

  function draw(now: number) {
    frame = 0;
    if (disposed || renderer.getContext().isContextLost()) return;
    if (pitch !== targetPitch) {
      const t = reducedMotion.matches ? 1 : Math.min(1, (now - animationStart) / 590);
      pitch = t === 1 ? targetPitch : THREE.MathUtils.lerp(startPitch, targetPitch, t * t * (3 - 2 * t));
      renderer.shadowMap.needsUpdate = true;
    }
    layers.forEach((layer, i) => {
      layer.visible = !isolated || i === selected;
      layer.position.y = isolated ? 0 : i * pitch;
    });
    frontBounce.position.y = isolated ? 3.7 : 4.1 + 3 * pitch;
    marker.visible = !isolated && selected >= 0 && selected < layers.length;
    marker.position.y = selected * pitch + 0.17;
    frameCamera();
    renderer.render(scene, camera);
    if (pitch !== targetPitch) invalidate();
  }

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(Math.max(window.devicePixelRatio || 1, 1.5), 2.5, Math.sqrt(6000000 / (width * height)));
    renderer.setDrawingBufferSize(width, height, ratio);
    camera.aspect = width / height;
    invalidate();
  }

  function zoomBy(factor: number) {
    zoom = clamp(zoom * factor, 0.70, 2.5);
    invalidate();
  }

  function resetView() {
    azimuth = HOME_AZIMUTH;
    elevation = HOME_ELEVATION;
    zoom = 1;
    invalidate();
  }

  function pointerDown(event: PointerEvent) {
    if (pointer || event.button !== 0 || !event.isPrimary) return;
    pointer = {id: event.pointerId, x: event.clientX, y: event.clientY, azimuth, elevation, dragged: false};
    canvas.setPointerCapture(event.pointerId);
  }
  function pointerMove(event: PointerEvent) {
    if (pointer?.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    if (!pointer.dragged && Math.hypot(dx, dy) < 4) return;
    pointer.dragged = true;
    azimuth = pointer.azimuth - dx * 0.008;
    elevation = clamp(pointer.elevation + dy * 0.006, 0.09, 1.40);
    invalidate();
  }
  function pointerUp(event: PointerEvent) {
    if (pointer?.id !== event.pointerId) return;
    const shouldPick = !pointer.dragged && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) < 5;
    pointer = undefined;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    if (!shouldPick) return;
    const box = canvas.getBoundingClientRect();
    ndc.set((event.clientX - box.left) / box.width * 2 - 1, 1 - (event.clientY - box.top) / box.height * 2);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(layers.filter(layer => layer.visible), true)[0];
    if (!hit) return;
    let owner = hit.object;
    while (owner.parent && owner.parent !== scene) owner = owner.parent;
    const index = layers.findIndex(layer => layer === owner);
    if (index >= 0) options.onSelect(index);
  }
  function cancelPointer(event: PointerEvent) {
    if (pointer?.id === event.pointerId) pointer = undefined;
  }
  function keyDown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    switch (event.key) {
      case 'ArrowLeft': azimuth -= 0.16; break;
      case 'ArrowRight': azimuth += 0.16; break;
      case 'ArrowUp': elevation = clamp(elevation + 0.12, 0.09, 1.4); break;
      case 'ArrowDown': elevation = clamp(elevation - 0.12, 0.09, 1.4); break;
      case '+': case '=': zoomBy(1.22); break;
      case '-': case '_': zoomBy(1 / 1.22); break;
      case 'Home': resetView(); break;
      default: return;
    }
    event.preventDefault();
    invalidate();
  }
  function contextLost(event: Event) {
    event.preventDefault();
    if (!disposed) options.onUnavailable();
  }

  const events = new AbortController();
  const listener = {signal: events.signal};
  canvas.addEventListener('pointerdown', pointerDown, listener);
  canvas.addEventListener('pointermove', pointerMove, listener);
  canvas.addEventListener('pointerup', pointerUp, listener);
  canvas.addEventListener('pointercancel', cancelPointer, listener);
  canvas.addEventListener('lostpointercapture', cancelPointer, listener);
  canvas.addEventListener('keydown', keyDown, listener);
  canvas.addEventListener('webglcontextlost', contextLost, listener);
  window.addEventListener('resize', resize, listener);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  renderer.shadowMap.needsUpdate = true;
  resize();

  return {
    setExploded(value: boolean) {
      targetPitch = value ? EXPLODED_PITCH : ASSEMBLED_PITCH;
      animationStart = performance.now();
      startPitch = pitch;
      invalidate();
    },
    setSelected(index: number) {
      selected = index;
      if (isolated) renderer.shadowMap.needsUpdate = true;
      invalidate();
    },
    setIsolated(value: boolean) {
      isolated = value;
      zoom = 1;
      renderer.shadowMap.needsUpdate = true;
      invalidate();
    },
    zoomBy,
    resetView,
    dispose() {
      if (disposed) return;
      disposed = true;
      events.abort();
      observer.disconnect();
      cancelAnimationFrame(frame);
      if (pointer && canvas.hasPointerCapture(pointer.id)) canvas.releasePointerCapture(pointer.id);
      releaseScene(scene);
      environment?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
