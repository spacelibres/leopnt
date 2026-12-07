'use client';

import {useEffect, useRef, useState} from 'react';
import * as THREE from 'three';
import {useCatalog} from './catalog-provider';
import {useTheme} from './theme-provider';
import {useIpLocation} from '@/hooks/use-ip-location';
import {EARTH_RADIUS, isFresh, observe, scenePosition, surfacePosition} from '@/lib/starlink';
import type {PitchVisual} from '@/lib/pitch-content';

const cameraTargets: Record<PitchVisual, [number, number, number]> = {
  hero: [0, 0.45, 3.1],
  constellation: [1.15, 1.2, 4.45],
  signal: [1.35, 0.38, 2.75],
  market: [0, 5.1, 0.7],
  timeline: [-2.05, 0.85, 3.15],
  vision: [0, 0.18, 2.25],
};

export function PitchScene({mode}: {mode: PitchVisual}) {
  const host = useRef<HTMLDivElement>(null);
  const {catalog} = useCatalog();
  const {palette} = useTheme();
  const {location} = useIpLocation();
  const latestMode = useRef(mode);
  const [state, setState] = useState<'loading' | 'ready' | 'fallback'>('loading');
  const stationKey = location ? `${location.latitude.toFixed(4)},${location.longitude.toFixed(4)}` : '';

  useEffect(() => {latestMode.current = mode;}, [mode]);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({antialias: true, alpha: true, powerPreference: 'low-power'});
    } catch {
      setState('fallback');
      return;
    }
    setState('loading');
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.setAttribute('aria-hidden', 'true');
    element.appendChild(renderer.domElement);

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80);
    camera.position.set(...cameraTargets[mode]);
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

    scene.add(new THREE.AmbientLight(0xffffff, 1.5));
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(-3.5, 4.2, 5.5);
    scene.add(key);
    const rim = new THREE.PointLight(primary, 2.2, 9);
    rim.position.set(2.7, -1.4, -3.2);
    scene.add(rim);

    const earthMaterial = new THREE.MeshPhongMaterial({
      color: deep.clone().lerp(primary, 0.16), emissive: deep, emissiveIntensity: 0.22, shininess: 30, specular: primary,
    });
    const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), earthMaterial);
    world.add(earth);
    const abort = new AbortController();
    let landTexture: THREE.CanvasTexture | undefined;
    fetch('/land.json', {signal: abort.signal}).then(response => response.json()).then((polygons: number[][][][]) => {
      if (abort.signal.aborted) return;
      const canvas = document.createElement('canvas');
      canvas.width = 2048; canvas.height = 1024;
      const context = canvas.getContext('2d');
      if (!context) return;
      context.fillStyle = `#${deep.getHexString()}`;
      context.fillRect(0, 0, canvas.width, canvas.height);
      const paths = new Path2D();
      for (const polygon of polygons) for (const ring of polygon) {
        let previous: number | undefined;
        ring.forEach(([lon, lat], index) => {
          const x = (lon + 180) / 360 * canvas.width, y = (90 - lat) / 180 * canvas.height;
          if (index === 0 || previous === undefined || Math.abs(x - previous) > 1024) paths.moveTo(x, y);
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
      new THREE.SphereGeometry(1.002, 32, 22),
      new THREE.MeshBasicMaterial({color: primary, wireframe: true, transparent: true, opacity: 0.11, depthWrite: false}),
    );
    world.add(wire);

    const atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.035, 64, 48),
      new THREE.ShaderMaterial({
        vertexShader: 'varying vec3 vNormal; varying vec3 vPosition; void main(){ vNormal=normalize(normalMatrix*normal); vec4 pos=modelViewMatrix*vec4(position,1.); vPosition=pos.xyz; gl_Position=projectionMatrix*pos; }',
        uniforms: {uGlow: {value: primary.clone().lerp(paper, 0.2)}},
        fragmentShader: 'uniform vec3 uGlow; varying vec3 vNormal; varying vec3 vPosition; void main(){float glow=pow(1.-abs(dot(normalize(vNormal),normalize(-vPosition))),3.); gl_FragColor=vec4(uGlow,glow*.6);}',
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      }),
    );
    world.add(atmosphere);

    const gridMaterial = new THREE.LineBasicMaterial({color: primary, transparent: true, opacity: 0.25, depthWrite: false});
    for (let lat = -60; lat <= 60; lat += 30) {
      const points = Array.from({length: 181}, (_, index) => new THREE.Vector3(...surfacePosition(lat, index * 2, 1.004)));
      world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), gridMaterial));
    }
    for (let lon = 0; lon < 360; lon += 30) {
      const points = Array.from({length: 181}, (_, index) => new THREE.Vector3(...surfacePosition(index - 90, lon, 1.004)));
      world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), gridMaterial));
    }

    const ringGroup = new THREE.Group();
    [[1.35, 24], [1.57, -18], [1.78, 58]].forEach(([radius, tilt], index) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.0016, 5, 180),
        new THREE.MeshBasicMaterial({color: index === 1 ? accent : primary, transparent: true, opacity: index === 1 ? 0.42 : 0.24, blending: THREE.AdditiveBlending, depthWrite: false}),
      );
      ring.rotation.x = Math.PI / 2.35;
      ring.rotation.y = tilt * Math.PI / 180;
      ring.rotation.z = index * 0.7;
      ringGroup.add(ring);
    });
    world.add(ringGroup);

    const starPositions = new Float32Array(2400 * 3);
    for (let index = 0; index < 2400; index++) {
      const radius = 8 + Math.random() * 20;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[index * 3] = radius * Math.sin(phi) * Math.cos(theta);
      starPositions[index * 3 + 1] = radius * Math.cos(phi);
      starPositions[index * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    scene.add(new THREE.Points(starGeometry, new THREE.PointsMaterial({
      color: paper.clone().lerp(primary, 0.35), size: 0.014, transparent: true, opacity: 0.9, sizeAttenuation: true, depthWrite: false,
    })));

    const records = catalog?.records ?? [];
    const epoch = catalog ? Date.parse(catalog.latestEpoch) : Date.now();
    const positions = new Float32Array(records.length * 3);
    const tints = new Float32Array(records.length * 3);
    const tint = new THREE.Color();
    records.forEach((record, index) => {
      const position = isFresh(record, epoch) ? scenePosition(record, epoch) : null;
      if (position) {
        positions[index * 3] = position[0] / EARTH_RADIUS;
        positions[index * 3 + 1] = position[1] / EARTH_RADIUS;
        positions[index * 3 + 2] = position[2] / EARTH_RADIUS;
      }
      tint.copy(record.inclination < 50 ? primary : record.inclination < 60 ? secondary : accent).lerp(paper, 0.26);
      tints[index * 3] = tint.r;
      tints[index * 3 + 1] = tint.g;
      tints[index * 3 + 2] = tint.b;
    });
    const satelliteGeometry = new THREE.BufferGeometry();
    satelliteGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    satelliteGeometry.setAttribute('color', new THREE.BufferAttribute(tints, 3));
    const satellites = new THREE.Points(satelliteGeometry, new THREE.PointsMaterial({
      size: 0.011, vertexColors: true, transparent: true, opacity: 1, sizeAttenuation: true,
      depthWrite: false, blending: THREE.AdditiveBlending,
    }));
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
            new THREE.LineBasicMaterial({color: orbitIndex === 1 ? accent : secondary, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false}),
          ));
        }
      });
    world.add(orbitGroup);

    const arcs = new THREE.Group();
    const pulses: {curve: THREE.QuadraticBezierCurve3; mesh: THREE.Mesh; offset: number}[] = [];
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
          new THREE.LineBasicMaterial({color: index % 2 ? accent : primary, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false}),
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
        new THREE.SphereGeometry(0.014, 12, 12),
        new THREE.MeshBasicMaterial({color: new THREE.Color(colors.planetOnDark)}),
      );
      marker.position.copy(start);
      arcs.add(marker);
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
    const clock = new THREE.Clock();
    const animate = () => {
      frame = requestAnimationFrame(animate);
      const delta = clock.getDelta();
      elapsed += delta;
      const now = performance.now();
      if (now - previous < 30) return;
      previous = now;
      const visual = latestMode.current;
      const [x, y, z] = cameraTargets[visual];
      target.set(x, y, z);
      if (!reduced.matches) {
        target.x += pointer.x * 0.22;
        target.y -= pointer.y * 0.16;
        world.rotation.y += delta * 0.045;
        ringGroup.rotation.y -= delta * 0.018;
      }
      camera.position.lerp(target, 0.045);
      camera.lookAt(visual === 'market' ? 0 : -0.32, 0, 0);
      arcs.visible = visual !== 'market';
      pulses.forEach(({curve, mesh, offset}) => {
        mesh.position.copy(curve.getPoint(reduced.matches ? 0.45 : (elapsed * 0.12 + offset) % 1));
      });
      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(animate);
    setState('ready');

    return () => {
      abort.abort();
      cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener('pointermove', onPointer);
      scene.traverse(object => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points) {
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
