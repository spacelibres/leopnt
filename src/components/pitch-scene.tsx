'use client';

import {useEffect, useRef, useState} from 'react';
import * as THREE from 'three';
import {useCatalog} from './catalog-provider';
import {useTheme} from './theme-provider';
import {useIpLocation} from '@/hooks/use-ip-location';
import {EARTH_RADIUS, isFresh, observe, scenePosition, surfacePosition} from '@/lib/starlink';
import type {PitchAct, PitchVisual} from '@/lib/pitch-content';

type RingSpec = {
  radius: number;
  tilt: [number, number, number];
  color: 'primary' | 'secondary' | 'accent';
  opacity: number;
};

type ScenePreset = {
  camera: [number, number, number];
  look: [number, number, number];
  spin: number;
  drift: number;
  grid: number;
  stars: number;
  point: number;
  arcs: boolean;
  ground: number;
  scan: boolean;
  rings: number[];
};

const H = Math.PI / 2;

/** Master ring pool; each visual picks a different subset. */
const ringPool: RingSpec[] = [
  {radius: 1.32, tilt: [H / 1.55, 0, 0], color: 'primary', opacity: 0.34},
  {radius: 1.54, tilt: [H / 1.15, 0.55, 0.35], color: 'secondary', opacity: 0.3},
  {radius: 1.76, tilt: [H / 1.85, -0.62, 0.9], color: 'accent', opacity: 0.32},
  {radius: 2.04, tilt: [H / 1.32, 0.18, 1.5], color: 'primary', opacity: 0.24},
];

const presets: Record<PitchVisual, ScenePreset> = {
  earth: {
    camera: [0, 0.5, 3.24], look: [0, 0.04, 0], spin: 0.038, drift: 0.09,
    grid: 0.16, stars: 2400, point: 0.011, arcs: false, ground: 0, scan: false, rings: [0, 1],
  },
  swarm: {
    camera: [1.7, 1.5, 4.55], look: [0, 0.12, 0], spin: 0.075, drift: 0.17,
    grid: 0.11, stars: 2000, point: 0.015, arcs: false, ground: 0, scan: false, rings: [0, 1, 2, 3],
  },
  signal: {
    camera: [1.18, 0.26, 2.48], look: [0.12, 0.02, 0], spin: 0.024, drift: 0.07,
    grid: 0.22, stars: 1200, point: 0.009, arcs: true, ground: 0, scan: true, rings: [1, 2],
  },
  orbit: {
    camera: [-1.92, 1.02, 3.16], look: [0, 0.06, 0], spin: 0.06, drift: 0.14,
    grid: 0.16, stars: 2600, point: 0.012, arcs: false, ground: 0, scan: false, rings: [0, 1, 2],
  },
  market: {
    camera: [0, 4.65, 2.55], look: [0, -0.12, 0], spin: 0.028, drift: 0.05,
    grid: 0.08, stars: 900, point: 0.008, arcs: false, ground: 0.2, scan: false, rings: [3],
  },
  grid: {
    camera: [0.78, 0.82, 2.32], look: [0, 0, 0], spin: 0.04, drift: 0.1,
    grid: 0.42, stars: 800, point: 0.01, arcs: true, ground: 0.16, scan: false, rings: [0, 2, 3],
  },
  risk: {
    camera: [-1.02, -0.52, 2.72], look: [0, 0.08, 0], spin: 0.018, drift: 0.045,
    grid: 0.06, stars: 600, point: 0.008, arcs: true, ground: 0, scan: true, rings: [1],
  },
  vision: {
    camera: [0, 0.16, 4.25], look: [0, 0.1, 0], spin: 0.052, drift: 0.12,
    grid: 0.14, stars: 3000, point: 0.0095, arcs: false, ground: 0, scan: false, rings: [0, 3],
  },
};

function actTint(act: PitchAct, primary: THREE.Color, secondary: THREE.Color, accent: THREE.Color, out: THREE.Color) {
  switch (act) {
    case 'context': out.copy(primary).lerp(secondary, 0.35); break;
    case 'technology': out.copy(secondary).lerp(primary, 0.16); break;
    case 'market': out.copy(accent).lerp(secondary, 0.22); break;
    case 'future': out.copy(accent).lerp(primary, 0.44); break;
  }
  return out;
}

export function PitchScene({mode, act}: {mode: PitchVisual; act: PitchAct}) {
  const host = useRef<HTMLDivElement>(null);
  const {catalog} = useCatalog();
  const {palette} = useTheme();
  const {location} = useIpLocation();
  const latestMode = useRef(mode);
  const latestAct = useRef(act);
  const [state, setState] = useState<'loading' | 'ready' | 'fallback'>('loading');
  const stationKey = location ? `${location.latitude.toFixed(4)},${location.longitude.toFixed(4)}` : '';

  useEffect(() => {latestMode.current = mode;}, [mode]);
  useEffect(() => {latestAct.current = act;}, [act]);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: THREE.WebGLRenderer;
    const rawDpr = window.devicePixelRatio || 1;
    const dpr = Math.min(rawDpr, 1.35);
    try {
      renderer = new THREE.WebGLRenderer({antialias: rawDpr < 1.5, alpha: true, powerPreference: 'low-power'});
    } catch {
      setState('fallback');
      return;
    }
    setState('loading');
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.setAttribute('aria-hidden', 'true');
    element.appendChild(renderer.domElement);

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 90);
    const startPreset = presets[mode];
    camera.position.set(...startPreset.camera);
    const pointer = {x: 0, y: 0};
    const onPointer = (event: PointerEvent) => {
      pointer.x = event.clientX / window.innerWidth - 0.5;
      pointer.y = event.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener('pointermove', onPointer, {passive: true});

    const world = new THREE.Group();
    scene.add(world);

    const colors = palette.colors;
    const primary = new THREE.Color(colors.primary);
    const secondary = new THREE.Color(colors.secondary);
    const accent = new THREE.Color(colors.accent);
    const paper = new THREE.Color(colors.surface);
    const deep = new THREE.Color(colors.deep);

    const tint = actTint(act, primary, secondary, accent, new THREE.Color());
    const desiredTint = tint.clone();

    scene.add(new THREE.AmbientLight(0xffffff, 1.45));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.1);
    keyLight.position.set(-3.5, 4.2, 5.5);
    scene.add(keyLight);
    const rim = new THREE.PointLight(tint, 2.4, 10);
    rim.position.set(2.7, -1.4, -3.2);
    scene.add(rim);

    const earthMaterial = new THREE.MeshPhongMaterial({
      color: deep.clone().lerp(primary, 0.16), emissive: deep, emissiveIntensity: 0.22, shininess: 30, specular: primary,
    });
    const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), earthMaterial);
    world.add(earth);

    const abort = new AbortController();
    let landTexture: THREE.CanvasTexture | undefined;
    fetch('/land.json', {signal: abort.signal}).then(response => response.json()).then((polygons: number[][][][]) => {
      if (abort.signal.aborted) return;
      const canvas = document.createElement('canvas');
      canvas.width = 1024; canvas.height = 512;
      const context = canvas.getContext('2d');
      if (!context) return;
      context.fillStyle = `#${deep.getHexString()}`;
      context.fillRect(0, 0, canvas.width, canvas.height);
      const paths = new Path2D();
      for (const polygon of polygons) for (const ring of polygon) {
        let previous: number | undefined;
        ring.forEach(([lon, lat], index) => {
          const x = (lon + 180) / 360 * canvas.width, y = (90 - lat) / 180 * canvas.height;
          if (index === 0 || previous === undefined || Math.abs(x - previous) > canvas.width / 2) paths.moveTo(x, y);
          else paths.lineTo(x, y);
          previous = x;
        });
        paths.closePath();
      }
      context.fillStyle = `#${primary.clone().lerp(paper, 0.08).getHexString()}`;
      context.fill(paths, 'evenodd');
      context.strokeStyle = `#${paper.clone().lerp(primary, 0.35).getHexString()}`;
      context.lineWidth = 0.85;
      context.stroke(paths);
      landTexture = new THREE.CanvasTexture(canvas);
      landTexture.colorSpace = THREE.SRGBColorSpace;
      earthMaterial.map = landTexture;
      earthMaterial.color.set(0xffffff);
      earthMaterial.needsUpdate = true;
    }).catch(() => {});

    const wire = new THREE.Mesh(
      new THREE.SphereGeometry(1.002, 24, 16),
      new THREE.MeshBasicMaterial({color: primary, wireframe: true, transparent: true, opacity: 0.1, depthWrite: false}),
    );
    world.add(wire);

    const atmosphereMaterial = new THREE.ShaderMaterial({
      vertexShader: 'varying vec3 vNormal; varying vec3 vPosition; void main(){ vNormal=normalize(normalMatrix*normal); vec4 pos=modelViewMatrix*vec4(position,1.); vPosition=pos.xyz; gl_Position=projectionMatrix*pos; }',
      uniforms: {uGlow: {value: tint.clone().lerp(paper, 0.16)}},
      fragmentShader: 'uniform vec3 uGlow; varying vec3 vNormal; varying vec3 vPosition; void main(){float glow=pow(1.-abs(dot(normalize(vNormal),normalize(-vPosition))),3.); gl_FragColor=vec4(uGlow,glow*.62);}',
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const atmosphere = new THREE.Mesh(new THREE.SphereGeometry(1.035, 32, 24), atmosphereMaterial);
    world.add(atmosphere);

    const gridMaterial = new THREE.LineBasicMaterial({color: primary, transparent: true, opacity: startPreset.grid, depthWrite: false});
    for (let lat = -60; lat <= 60; lat += 30) {
      const points = Array.from({length: 181}, (_, index) => new THREE.Vector3(...surfacePosition(lat, index * 2, 1.004)));
      world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), gridMaterial));
    }
    for (let lon = 0; lon < 360; lon += 30) {
      const points = Array.from({length: 181}, (_, index) => new THREE.Vector3(...surfacePosition(index - 90, lon, 1.004)));
      world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), gridMaterial));
    }

    const ringGroup = new THREE.Group();
    const rings = ringPool.map((spec) => {
      const material = new THREE.MeshBasicMaterial({
        color: spec.color === 'accent' ? accent : spec.color === 'secondary' ? secondary : primary,
        transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(spec.radius, 0.0018, 4, 120), material);
      mesh.rotation.set(...spec.tilt);
      ringGroup.add(mesh);
      return {mesh, material, base: spec.opacity};
    });
    world.add(ringGroup);

    const ground = new THREE.GridHelper(7.4, 30, primary, primary);
    ground.position.y = -1.42;
    const groundMaterial = ground.material as THREE.LineBasicMaterial;
    groundMaterial.transparent = true;
    groundMaterial.opacity = 0;
    groundMaterial.depthWrite = false;
    ground.visible = false;
    world.add(ground);

    const starPositions = new Float32Array(1400 * 3);
    for (let index = 0; index < 1400; index++) {
      const radius = 8 + Math.random() * 22;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[index * 3] = radius * Math.sin(phi) * Math.cos(theta);
      starPositions[index * 3 + 1] = radius * Math.cos(phi);
      starPositions[index * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMaterial = new THREE.PointsMaterial({
      color: paper.clone().lerp(primary, 0.35), size: 0.014, transparent: true, opacity: 0.9, sizeAttenuation: true, depthWrite: false,
    });
    scene.add(new THREE.Points(starGeometry, starMaterial));

    const records = catalog?.records ?? [];
    const epoch = catalog ? Date.parse(catalog.latestEpoch) : Date.now();
    const displayRecords = records.filter((_, index) => index % 2 === 0);
    const positions = new Float32Array(displayRecords.length * 3);
    const tints = new Float32Array(displayRecords.length * 3);
    const recordTint = new THREE.Color();
    displayRecords.forEach((record, index) => {
      const position = isFresh(record, epoch) ? scenePosition(record, epoch) : null;
      if (position) {
        positions[index * 3] = position[0] / EARTH_RADIUS;
        positions[index * 3 + 1] = position[1] / EARTH_RADIUS;
        positions[index * 3 + 2] = position[2] / EARTH_RADIUS;
      }
      recordTint.copy(record.inclination < 50 ? primary : record.inclination < 60 ? secondary : accent).lerp(paper, 0.26);
      tints[index * 3] = recordTint.r;
      tints[index * 3 + 1] = recordTint.g;
      tints[index * 3 + 2] = recordTint.b;
    });
    const satelliteGeometry = new THREE.BufferGeometry();
    satelliteGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    satelliteGeometry.setAttribute('color', new THREE.BufferAttribute(tints, 3));
    const satelliteMaterial = new THREE.PointsMaterial({
      color: new THREE.Color(0xffffff), size: startPreset.point, vertexColors: true, transparent: true, opacity: 1,
      sizeAttenuation: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const satellites = new THREE.Points(satelliteGeometry, satelliteMaterial);
    satellites.frustumCulled = false;
    world.add(satellites);

    const orbitGroup = new THREE.Group();
    [records[Math.floor(records.length * 0.12)], records[Math.floor(records.length * 0.48)], records[Math.floor(records.length * 0.78)]]
      .filter((record): record is NonNullable<typeof record> => Boolean(record))
      .forEach((record, orbitIndex) => {
        const period = 86400000 / record.meanMotion;
        const points: THREE.Vector3[] = [];
        for (let step = 0; step <= 180; step++) {
          const position = scenePosition(record, epoch + period * step / 180);
          if (position) points.push(new THREE.Vector3(...position).divideScalar(EARTH_RADIUS));
        }
        if (points.length > 1) {
          orbitGroup.add(new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(points),
            new THREE.LineBasicMaterial({color: orbitIndex === 1 ? accent : secondary, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false}),
          ));
        }
      });
    world.add(orbitGroup);

    const arcs = new THREE.Group();
    const pulses: {curve: THREE.QuadraticBezierCurve3; mesh: THREE.Mesh; offset: number}[] = [];
    let scan: THREE.Mesh | undefined;
    let scanMaterial: THREE.MeshBasicMaterial | undefined;
    if (location) {
      const station = {lat: location.latitude, lon: location.longitude, height: 0};
      const start = new THREE.Vector3(...surfacePosition(station.lat, station.lon, 1.012));
      const candidates: {record: (typeof records)[number]; elevation: number}[] = [];
      const stride = Math.max(1, Math.floor(records.length / 2600));
      for (let index = 0; index < records.length; index += stride) {
        const record = records[index];
        if (!isFresh(record, epoch)) continue;
        const look = observe(record, epoch, station);
        if (look && look.elevation > 8) candidates.push({record, elevation: look.elevation});
      }
      candidates.sort((a, b) => b.elevation - a.elevation);
      candidates.slice(0, 5).forEach(({record}, index) => {
        const position = scenePosition(record, epoch);
        if (!position) return;
        const end = new THREE.Vector3(...position).divideScalar(EARTH_RADIUS);
        const middle = start.clone().add(end).multiplyScalar(0.5).normalize().multiplyScalar(1.32);
        const curve = new THREE.QuadraticBezierCurve3(start, middle, end);
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(curve.getPoints(56)),
          new THREE.LineBasicMaterial({color: index % 2 ? accent : primary, transparent: true, opacity: index % 2 ? 0.38 : 0.3, blending: THREE.AdditiveBlending, depthWrite: false}),
        );
        arcs.add(line);
        const pulse = new THREE.Mesh(
          new THREE.SphereGeometry(0.009, 8, 8),
          new THREE.MeshBasicMaterial({color: paper, transparent: true, opacity: 0.95}),
        );
        arcs.add(pulse);
        pulses.push({curve, mesh: pulse, offset: index / 5});
      });
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.015, 14, 14),
        new THREE.MeshBasicMaterial({color: new THREE.Color(colors.planetOnDark)}),
      );
      marker.position.copy(start);
      arcs.add(marker);
      scanMaterial = new THREE.MeshBasicMaterial({color: accent, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending});
      scan = new THREE.Mesh(new THREE.RingGeometry(0.035, 0.044, 56), scanMaterial);
      scan.position.copy(start);
      scan.lookAt(0, 0, 0);
      arcs.add(scan);
    }
    world.add(arcs);

    const resize = new ResizeObserver(() => {
      const {width, height} = element.getBoundingClientRect();
      if (!width || !height) return;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    });
    resize.observe(element);

    let frame = 0;
    let elapsed = 0;
    let previous = 0;
    const target = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();
    const clock = new THREE.Clock();
    const baseLook = new THREE.Vector3(...startPreset.look);
    const white = new THREE.Color(0xffffff);
    const scratch = new THREE.Color();

    const animate = () => {
      frame = requestAnimationFrame(animate);
      if (document.visibilityState === 'hidden') return;
      const delta = Math.min(clock.getDelta(), 0.1);
      elapsed += delta;
      const now = performance.now();
      if (now - previous < 40) return;
      previous = now;

      const preset = presets[latestMode.current];
      const motion = reduced.matches ? 0 : 1;
      const ease = reduced.matches ? 1 : 1 - Math.exp(-delta * 3.4);

      target.set(
        preset.camera[0] + motion * (Math.sin(elapsed * 0.19) * preset.drift + pointer.x * 0.24),
        preset.camera[1] + motion * (Math.cos(elapsed * 0.23) * preset.drift * 0.72 - pointer.y * 0.17),
        preset.camera[2] + motion * Math.sin(elapsed * 0.13) * preset.drift * 0.5,
      );
      camera.position.lerp(target, ease);
      baseLook.set(preset.look[0], preset.look[1], preset.look[2]);
      lookTarget.lerp(baseLook, ease);
      camera.lookAt(lookTarget);

      if (!reduced.matches) {
        world.rotation.y += delta * preset.spin;
        ringGroup.rotation.y -= delta * preset.spin * 0.55;
        ringGroup.rotation.z += delta * preset.spin * 0.12;
        orbitGroup.rotation.y = Math.sin(elapsed * 0.04) * 0.12;
      }

      const blend = reduced.matches ? 1 : 1 - Math.exp(-delta * 4.2);
      actTint(latestAct.current, primary, secondary, accent, desiredTint);
      rim.color.lerp(desiredTint, blend);
      atmosphereMaterial.uniforms.uGlow.value.lerp(scratch.copy(desiredTint).lerp(paper, 0.16), blend);
      gridMaterial.color.lerp(scratch.copy(desiredTint).lerp(primary, 0.5), blend);
      starMaterial.color.lerp(scratch.copy(paper).lerp(desiredTint, 0.4), blend);
      satelliteMaterial.color.lerp(scratch.copy(white).lerp(desiredTint, 0.42), blend);
      satelliteMaterial.size += (preset.point - satelliteMaterial.size) * blend;
      gridMaterial.opacity += (preset.grid - gridMaterial.opacity) * blend;
      starMaterial.opacity += (Math.min(1, preset.stars / 1800) - starMaterial.opacity) * blend;

      rings.forEach((ring, index) => {
        const visible = preset.rings.includes(index);
        ring.material.opacity += ((visible ? ring.base : 0) - ring.material.opacity) * blend;
        ring.mesh.visible = ring.material.opacity > 0.005;
      });

      const groundOpacity = preset.ground;
      groundMaterial.opacity += (groundOpacity - groundMaterial.opacity) * blend;
      ground.visible = groundMaterial.opacity > 0.01;

      arcs.visible = preset.arcs;
      if (arcs.visible) {
        pulses.forEach(({curve, mesh, offset}) => {
          mesh.position.copy(curve.getPoint(reduced.matches ? 0.45 : (elapsed * 0.12 + offset) % 1));
        });
      }
      if (scan && scanMaterial) {
        const progress = reduced.matches ? 0.4 : (elapsed * 0.42) % 1;
        scan.visible = preset.scan;
        scan.scale.setScalar(1 + progress * 2.6);
        scanMaterial.opacity = preset.scan ? 0.6 * (1 - progress) : 0;
      }

      renderer.render(scene, camera);
    };
    lookTarget.copy(baseLook);
    frame = requestAnimationFrame(animate);
    setState('ready');

    return () => {
      abort.abort();
      cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener('pointermove', onPointer);
      scene.traverse(object => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points || object instanceof THREE.GridHelper) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach(material => material.dispose());
        }
      });
      landTexture?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [catalog, palette, stationKey, location]);

  return <div ref={host} className="pitch-scene" data-state={state} aria-hidden="true">
    {state === 'fallback' && <div className="pitch-scene-fallback"><i/><i/><i/></div>}
  </div>;
}
