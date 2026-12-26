import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  createTireGrittyPBR,
  createBrakeRotorTexture,
  createHeatBluedMetalTexture,
  createGalvanizedSteelPBR,
} from '../TextureFactory.js';

/**
 * Shared procedural mechanical parts library for all 8 Arsenal cars.
 * Builds high-craft sub-assemblies using ExtrudeGeometry, LatheGeometry, and TubeGeometry:
 * - Beveled rubber tires & 4 selectable deep-dish rim styles (5spoke, turbine, cyberblade, beadlock)
 * - Slotted brake discs & painted calipers nested inside every hub
 * - Double-wishbone tubular control arms & helical coilover springs
 * - Exposed V8 engine blocks, supercharger blowers, & curved chrome exhaust headers
 * - LatheGeometry jet turbines with heat-blued outer tips & shader plasma afterburners
 * - Recessed bezel headlights/taillights, dual-pylon GT wings, front splitters & rear diffusers
 */

export const RIM_STYLES = Object.freeze([
  Object.freeze({ id: '5spoke', label: '5-Spoke Deep Dish' }),
  Object.freeze({ id: 'turbine', label: 'Mesh Turbine' }),
  Object.freeze({ id: 'cyberblade', label: 'Cyber Blade' }),
  Object.freeze({ id: 'beadlock', label: 'Off-Road Beadlock' }),
]);

export const BOOST_THEMES = Object.freeze([
  Object.freeze({ id: 'plasma-classic', label: 'Plasma Classic', inner: '#1ab8ff', outer: '#ff5a0a' }),
  Object.freeze({ id: 'cyber-cyan', label: 'Cyber Cyan', inner: '#d9fbff', outer: '#00a6ff' }),
  Object.freeze({ id: 'crimson-hell', label: 'Crimson Hellfire', inner: '#ffde66', outer: '#ff1f3a' }),
  Object.freeze({ id: 'toxic-volt', label: 'Toxic Volt', inner: '#e8ff78', outer: '#14d95c' }),
  Object.freeze({ id: 'royal-violet', label: 'Royal Violet', inner: '#ffe0ff', outer: '#9b3bff' }),
]);

export const boxGeo = (w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) =>
  new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);

export const cylGeo = (rTop, rBot, len, x = 0, y = 0, z = 0, axis = 'z', seg = 20) => {
  const g = new THREE.CylinderGeometry(rTop, rBot, len, seg);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  if (axis === 'x') g.rotateZ(Math.PI / 2);
  return g.translate(x, y, z);
};

export function profileGeo(width, draw, bevel = 0.055, curveSegments = 14) {
  const s = new THREE.Shape();
  draw(s);
  const depth = Math.max(0.05, width - bevel * 2);
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelThickness: bevel,
    bevelSize: bevel * 0.72,
    bevelSegments: 3,
    curveSegments,
  });
  g.translate(0, 0, -depth * 0.5).rotateY(-Math.PI * 0.5);
  g.computeVertexNormals();
  return g;
}

export function mergeParts(parts) {
  const normalized = [];
  for (const raw of parts) {
    if (!raw) continue;
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const cnt = g.attributes.position.count;
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(cnt * 2), 2));
    }
    // Strip unexpected extra attrs to keep mergeGeometries reliable
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') g.deleteAttribute(key);
    }
    normalized.push(g);
  }
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  if (merged) merged.computeVertexNormals();
  return merged;
}

export function addMerged(parts, mat, parent, { castShadow = true, receiveShadow = true } = {}) {
  const geo = mergeParts(parts);
  if (!geo) return null;
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  parent.add(m);
  return m;
}

/** Shared material & texture pack per car instance (cleanly tracked for zero-leak dispose). */
export function createCarMaterialPack({
  anisotropy = 8,
  rimColor = '#c4ced8',
  caliperColor = '#4ec0ff',
  accentColor = '#4ec0ff',
} = {}) {
  const tirePBR = createTireGrittyPBR(anisotropy);
  const rotorPBR = createBrakeRotorTexture(anisotropy);
  const heatTip = createHeatBluedMetalTexture(anisotropy);
  const steelPBR = createGalvanizedSteelPBR(anisotropy);

  const matteDark = new THREE.MeshStandardMaterial({
    color: '#121519', roughness: 0.86, metalness: 0.24,
    normalMap: steelPBR.normalMap, normalScale: new THREE.Vector2(0.45, 0.45),
  });
  const wellLiner = new THREE.MeshStandardMaterial({
    color: '#07080a', roughness: 0.97, metalness: 0.04, side: THREE.DoubleSide,
  });
  const steel = new THREE.MeshStandardMaterial({
    color: '#9aa4b0', map: steelPBR.map, roughnessMap: steelPBR.roughnessMap,
    normalMap: steelPBR.normalMap, normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 1.0, metalness: 0.92, envMapIntensity: 1.45,
  });
  const chrome = new THREE.MeshStandardMaterial({
    color: '#e6edf4', roughness: 0.14, metalness: 0.98, envMapIntensity: 1.75,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor, roughness: 0.22, metalness: 0.92, envMapIntensity: 1.6,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: caliperColor, roughness: 0.3, metalness: 0.52,
  });
  const rotorMat = new THREE.MeshStandardMaterial({
    map: rotorPBR.map, normalMap: rotorPBR.normalMap, normalScale: new THREE.Vector2(1.75, 1.75),
    roughness: 0.36, metalness: 0.92,
  });
  const rubber = new THREE.MeshStandardMaterial({
    map: tirePBR.map, normalMap: tirePBR.normalMap, normalScale: new THREE.Vector2(2.1, 2.1),
    roughnessMap: tirePBR.roughnessMap, roughness: 1.0, metalness: 0.04,
  });
  const heatMetal = new THREE.MeshStandardMaterial({
    map: heatTip.map, roughnessMap: heatTip.roughnessMap, roughness: 1.0, metalness: 0.94, envMapIntensity: 1.65,
  });
  const sootMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.96, metalness: 0.08 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#0a131a', roughness: 0.08, metalness: 0.28, clearcoat: 1.0, clearcoatRoughness: 0.06, envMapIntensity: 1.7,
  });
  const engineBlock = new THREE.MeshStandardMaterial({ color: '#2b3038', roughness: 0.62, metalness: 0.78 });
  const valveCover = new THREE.MeshPhysicalMaterial({ color: '#b52222', roughness: 0.28, metalness: 0.6, clearcoat: 0.75 });
  const coilSpring = new THREE.MeshStandardMaterial({ color: '#e65a1c', roughness: 0.32, metalness: 0.65 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor, emissive: accentColor, emissiveIntensity: 1.8, roughness: 0.25,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#fff8ea', emissive: '#fff0cc', emissiveIntensity: 3.4, roughness: 0.15,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: '#3a0404', emissive: '#ff1818', emissiveIntensity: 1.0, roughness: 0.2,
  });
  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: '#d0d6dc', emissive: '#ffffff', emissiveIntensity: 0.0, roughness: 0.2,
  });

  const owned = [
    tirePBR.map, tirePBR.normalMap, tirePBR.roughnessMap,
    rotorPBR.map, rotorPBR.normalMap,
    heatTip.map, heatTip.roughnessMap,
    steelPBR.map, steelPBR.normalMap, steelPBR.roughnessMap,
    matteDark, wellLiner, steel, chrome, rimMat, caliperMat, rotorMat, rubber,
    heatMetal, sootMat, glass, engineBlock, valveCover, coilSpring,
    accentMat, headlightMat, brakeLightMat, reverseLightMat,
  ];

  return {
    matteDark, wellLiner, steel, chrome, rimMat, caliperMat, rotorMat, rubber,
    heatMetal, sootMat, glass, engineBlock, valveCover, coilSpring,
    accentMat, headlightMat, brakeLightMat, reverseLightMat,
    owned,
  };
}

/** Beveled tire LatheGeometry with rounded sidewalls & recessed bead lip. */
export function createTireGeometry(radius = 0.4, width = 0.36) {
  const hw = width * 0.5;
  const rInner = radius * 0.68;
  const rLip = radius * 0.72;
  const rSide = radius * 0.91;
  const pts = [
    new THREE.Vector2(rInner, -hw * 0.88),
    new THREE.Vector2(rLip, -hw * 0.94),
    new THREE.Vector2(rSide, -hw),
    new THREE.Vector2(radius, -hw * 0.68),
    new THREE.Vector2(radius, hw * 0.68),
    new THREE.Vector2(rSide, hw),
    new THREE.Vector2(rLip, hw * 0.94),
    new THREE.Vector2(rInner, hw * 0.88),
  ];
  return new THREE.LatheGeometry(pts, 28).rotateZ(Math.PI * 0.5);
}

/** Generates geometry for any of the 4 selectable deep-dish rim styles. */
export function createRimGeometry(rimStyle = '5spoke', radius = 0.4, width = 0.36, side = 1) {
  const rBarrel = radius * 0.69;
  const out = side * width * 0.42;
  const parts = [
    // Deep dish outer lip & inner barrel
    new THREE.TorusGeometry(rBarrel, radius * 0.068, 8, 28).rotateY(Math.PI * 0.5).translate(out, 0, 0),
    new THREE.CylinderGeometry(rBarrel * 0.98, rBarrel * 0.98, width * 0.78, 24, 1, true).rotateZ(Math.PI * 0.5),
    cylGeo(radius * 0.17, radius * 0.19, width * 0.24, out * 0.62, 0, 0, 'x', 14), // center hub cap
  ];

  if (rimStyle === 'turbine') {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      parts.push(
        boxGeo(0.032, rBarrel * 0.86, radius * 0.09, 0, rBarrel * 0.44, 0, 0.28, 0, 0)
          .rotateX(a)
          .translate(out * 0.78, 0, 0),
      );
    }
  } else if (rimStyle === 'cyberblade') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      parts.push(
        boxGeo(0.036, rBarrel * 0.92, radius * 0.2, 0, rBarrel * 0.45, 0, 0, 0.18, 0)
          .rotateX(a)
          .translate(out * 0.84, 0, 0),
      );
    }
    parts.push(new THREE.TorusGeometry(rBarrel * 0.48, radius * 0.035, 6, 6).rotateY(Math.PI * 0.5).translate(out * 0.86, 0, 0));
  } else if (rimStyle === 'beadlock') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      parts.push(boxGeo(0.042, rBarrel * 0.84, radius * 0.14, 0, rBarrel * 0.42, 0).rotateX(a).translate(out * 0.7, 0, 0));
    }
    // Chunky outer beadlock bolts ring
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      parts.push(
        cylGeo(radius * 0.034, radius * 0.034, 0.055, out + side * 0.02, Math.sin(a) * rBarrel * 0.95, Math.cos(a) * rBarrel * 0.95, 'x', 6),
      );
    }
  } else {
    // 5-Spoke Deep Dish (default)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      parts.push(
        boxGeo(0.046, rBarrel * 0.88, radius * 0.17, 0, rBarrel * 0.44, 0, 0, 0, side * -0.1)
          .rotateX(a)
          .translate(out * 0.74, 0, 0),
      );
    }
  }

  return mergeParts(parts);
}

/** Builds a single articulated wheel (knuckle + steering + spinning tire/rim/rotor + fixed caliper). */
export function buildWheelUnit({
  name,
  x,
  y,
  z,
  radius = 0.4,
  width = 0.36,
  rimStyle = '5spoke',
  mats,
}) {
  const side = Math.sign(x) || 1;
  const knuckle = new THREE.Group();
  knuckle.name = `wheel-knuckle-${name}`;
  knuckle.position.set(x, y, z);

  const wheelSpin = new THREE.Group();
  wheelSpin.name = `wheel-spin-${name}`;

  const tireMesh = new THREE.Mesh(createTireGeometry(radius, width), mats.rubber);
  tireMesh.castShadow = true;
  tireMesh.receiveShadow = true;
  wheelSpin.add(tireMesh);

  const rimGeo = createRimGeometry(rimStyle, radius, width, side);
  const rimMesh = new THREE.Mesh(rimGeo, mats.rimMat);
  rimMesh.castShadow = true;
  rimMesh.userData.rimMeta = { radius, width, side };
  wheelSpin.add(rimMesh);

  const rotorMesh = new THREE.Mesh(
    cylGeo(radius * 0.54, radius * 0.54, width * 0.12, side * width * 0.08, 0, 0, 'x', 22),
    mats.rotorMat,
  );
  wheelSpin.add(rotorMesh);

  const caliperMesh = new THREE.Mesh(
    boxGeo(width * 0.22, radius * 0.34, radius * 0.48, side * width * 0.18, radius * 0.38, -radius * 0.18),
    mats.caliperMat,
  );
  knuckle.add(caliperMesh, wheelSpin);

  return {
    name,
    isFront: z > 0,
    baseX: x,
    baseY: y,
    baseZ: z,
    radius,
    width,
    knuckle,
    wheelSpin,
    rimMesh,
    caliperMesh,
  };
}

/** Double-wishbone tubular control arms + helical coilover spring connecting chassis to wheel hub. */
export function buildWishboneSuspension({ startX, endX, hubY, z, mats }) {
  const group = new THREE.Group();
  const s = Math.sign(endX) || 1;
  const x0 = startX * s;
  const x1 = endX * s;

  const arms = [
    new THREE.LineCurve3(new THREE.Vector3(x0, hubY + 0.13, z - 0.19), new THREE.Vector3(x1, hubY + 0.1, z)),
    new THREE.LineCurve3(new THREE.Vector3(x0, hubY + 0.13, z + 0.19), new THREE.Vector3(x1, hubY + 0.1, z)),
    new THREE.LineCurve3(new THREE.Vector3(x0, hubY - 0.11, z - 0.2), new THREE.Vector3(x1, hubY - 0.09, z)),
    new THREE.LineCurve3(new THREE.Vector3(x0, hubY - 0.11, z + 0.2), new THREE.Vector3(x1, hubY - 0.09, z)),
  ];
  const armParts = arms.map((c) => new THREE.TubeGeometry(c, 4, 0.026, 6, false));
  // Shock piston
  armParts.push(
    new THREE.TubeGeometry(
      new THREE.LineCurve3(new THREE.Vector3((x0 + x1) * 0.45, hubY + 0.42, z), new THREE.Vector3((x0 + x1) * 0.72, hubY - 0.02, z)),
      2,
      0.028,
      8,
      false,
    ),
  );
  addMerged(armParts, mats.steel, group);

  // Helical coilover spring around the shock piston
  const coilPts = [];
  const p0 = new THREE.Vector3((x0 + x1) * 0.46, hubY + 0.39, z);
  const p1 = new THREE.Vector3((x0 + x1) * 0.7, hubY + 0.02, z);
  const dir = p1.clone().sub(p0).normalize();
  const upRef = new THREE.Vector3(0, 0, 1);
  const u = dir.clone().cross(upRef).normalize();
  const v = dir.clone().cross(u).normalize();
  for (let i = 0; i <= 32; i++) {
    const t = i / 32;
    const ang = t * Math.PI * 10;
    const c = p0.clone().lerp(p1, t).addScaledVector(u, Math.cos(ang) * 0.062).addScaledVector(v, Math.sin(ang) * 0.062);
    coilPts.push(c);
  }
  const coilMesh = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPts), 36, 0.015, 6, false),
    mats.coilSpring,
  );
  coilMesh.castShadow = true;
  group.add(coilMesh);
  return group;
}

/** Exposed V8 engine block with ribbed valve covers, optional blower scoop & side exhaust headers. */
export function buildV8Engine({ pos = [0, 0.32, 0.9], scale = 1, mats, blower = true, headers = true }) {
  const g = new THREE.Group();
  g.position.set(...pos);
  g.scale.setScalar(scale);

  addMerged([boxGeo(0.56, 0.34, 0.74, 0, 0, 0), cylGeo(0.14, 0.14, 0.78, 0, 0.08, 0.36)], mats.engineBlock, g);
  addMerged([
    boxGeo(0.18, 0.13, 0.68, -0.24, 0.2, 0, 0, 0, 0.52),
    boxGeo(0.18, 0.13, 0.68, 0.24, 0.2, 0, 0, 0, -0.52),
  ], mats.valveCover, g);

  const chromeParts = [];
  if (blower) {
    chromeParts.push(
      boxGeo(0.32, 0.24, 0.48, 0, 0.34, -0.02),
      boxGeo(0.38, 0.16, 0.34, 0, 0.52, 0.1), // blower scoop housing
    );
    for (const bx of [-0.11, 0, 0.11]) {
      chromeParts.push(cylGeo(0.052, 0.052, 0.06, bx, 0.52, 0.29, 'z', 10)); // triple butterfly intakes
    }
  }
  if (headers) {
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const z0 = 0.22 - i * 0.22;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * 0.28, 0.14, z0),
          new THREE.Vector3(sx * 0.56, 0.04, z0 - 0.12),
          new THREE.Vector3(sx * 0.68, -0.14, z0 - 0.42),
          new THREE.Vector3(sx * 0.74, -0.16, -0.78),
        ]);
        chromeParts.push(new THREE.TubeGeometry(curve, 12, 0.036, 8, false));
      }
    }
  }
  if (chromeParts.length > 0) addMerged(chromeParts, mats.chrome, g);
  return g;
}

/** Detailed LatheGeometry jet turbine thruster with heat-blued outer shroud & glowing inner core. */
export function buildJetTurbine({ pos = [0, 0.28, -2.0], radius = 0.17, length = 0.68, mats }) {
  const g = new THREE.Group();
  g.position.set(...pos);

  const shroudPts = [
    new THREE.Vector2(radius * 0.85, -length * 0.5),
    new THREE.Vector2(radius * 1.05, -length * 0.25),
    new THREE.Vector2(radius * 1.0, length * 0.35),
    new THREE.Vector2(radius * 1.12, length * 0.5),
  ];
  const shroud = new THREE.Mesh(new THREE.LatheGeometry(shroudPts, 20).rotateX(-Math.PI * 0.5), mats.heatMetal);
  shroud.castShadow = true;
  g.add(shroud);

  const lip = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 1.0, radius * 0.14, 8, 20).translate(0, 0, -length * 0.5),
    mats.sootMat,
  );
  const core = new THREE.Mesh(cylGeo(radius * 0.62, radius * 0.62, 0.05, 0, 0, -length * 0.46, 'z', 14), mats.accentMat);
  const blades = [];
  for (let i = 0; i < 6; i++) {
    blades.push(boxGeo(radius * 1.35, 0.025, 0.035, 0, 0, -length * 0.34).rotateZ((i * Math.PI) / 3));
  }
  addMerged(blades, mats.steel, g);
  g.add(lip, core);

  return g;
}

/** Shader-animated plasma afterburners anchored to all car thruster positions + dynamic PointLight. */
export function buildAfterburners(thrusters, theme = BOOST_THEMES[0]) {
  const flamesGroup = new THREE.Group();
  flamesGroup.name = 'car-afterburners';
  flamesGroup.visible = false;

  const mats = [];
  for (const [r, len, gain] of [[0.2, 2.35, 1.75], [0.1, 1.3, 3.1]]) {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uInner: { value: new THREE.Color(theme.inner) },
        uOuter: { value: new THREE.Color(theme.outer) },
      },
      vertexShader: `varying vec2 vUv; uniform float uTime; void main(){ vUv=uv; vec3 p=position;
        p.xy += vec2(sin(p.z*9.0+uTime*31.0), cos(p.z*7.0+uTime*27.0))*0.05*uv.y;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }`,
      fragmentShader: `varying vec2 vUv; uniform float uTime; uniform vec3 uInner; uniform vec3 uOuter;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.0),f.x),f.y);}
        void main(){ vec2 q=vec2(vUv.x*14.0, vUv.y*5.0-uTime*11.0); float f=n(q)*0.65+n(q*2.3)*0.35;
          vec3 c=mix(uInner, uOuter, smoothstep(0.2,0.65,vUv.y+f*0.25));
          gl_FragColor=vec4(c*${gain.toFixed(1)}, (1.0-vUv.y)*smoothstep(0.15,0.75,f+0.4-vUv.y*0.4)); }`,
    });
    mats.push(mat);

    const cones = thrusters.map((t) =>
      new THREE.ConeGeometry(r, len, 18, 8, true).rotateX(-Math.PI * 0.5).translate(t.x, t.y, t.z - len * 0.5),
    );
    const m = new THREE.Mesh(mergeParts(cones), mat);
    m.onBeforeRender = () => { mat.uniforms.uTime.value = performance.now() / 1000; };
    flamesGroup.add(m);
  }

  const avgZ = thrusters.reduce((a, b) => a + b.z, 0) / Math.max(1, thrusters.length);
  const avgY = thrusters.reduce((a, b) => a + b.y, 0) / Math.max(1, thrusters.length);
  const boostLight = new THREE.PointLight(theme.outer, 0, 16, 1.8);
  boostLight.position.set(0, avgY, avgZ - 0.8);

  const setTheme = (nextTheme) => {
    for (const m of mats) {
      m.uniforms.uInner.value.set(nextTheme.inner);
      m.uniforms.uOuter.value.set(nextTheme.outer);
    }
    boostLight.color.set(nextTheme.outer);
  };

  return { flamesGroup, boostLight, flameMats: mats, setTheme };
}

/** Recessed bezel headlight or taillight unit with housing & lens. */
export function buildRecessedLight({ w = 0.28, h = 0.12, pos = [0, 0, 2], rotY = 0, mats, isRear = false, isReverse = false }) {
  const g = new THREE.Group();
  g.position.set(...pos);
  g.rotation.y = rotY;
  const housing = new THREE.Mesh(boxGeo(w + 0.05, h + 0.04, 0.08, 0, 0, -0.02), mats.matteDark);
  const emitterMat = isReverse ? mats.reverseLightMat : isRear ? mats.brakeLightMat : mats.headlightMat;
  const emitter = new THREE.Mesh(boxGeo(w, h, 0.03, 0, 0, 0.012), emitterMat);
  g.add(housing, emitter);
  return g;
}

/** Dual-pylon GT spoiler wing with airfoil blade & beveled endplates. */
export function buildGTWing({ width = 1.9, y = 0.56, z = -1.96, height = 0.42, mats, paintMat = null }) {
  const g = new THREE.Group();
  g.position.set(0, y, z);
  const pylons = [
    boxGeo(0.055, height, 0.24, -width * 0.24, height * 0.5, 0, -0.22),
    boxGeo(0.055, height, 0.24, width * 0.24, height * 0.5, 0, -0.22),
    boxGeo(0.035, 0.22, 0.42, -width * 0.5, height + 0.02, -0.06, 0.12),
    boxGeo(0.035, 0.22, 0.42, width * 0.5, height + 0.02, -0.06, 0.12),
  ];
  addMerged(pylons, mats.matteDark, g);
  const blade = new THREE.Mesh(boxGeo(width, 0.055, 0.34, 0, height + 0.04, -0.06, 0.18), paintMat ?? mats.matteDark);
  blade.castShadow = true;
  g.add(blade);
  return g;
}

/** Low front carbon splitter with vertical tie-rod struts. */
export function buildFrontSplitter({ width = 2.02, y = -0.32, z = 2.15, depth = 0.36, mats }) {
  const parts = [boxGeo(width, 0.06, depth, 0, y, z)];
  for (const sx of [-width * 0.3, width * 0.3]) {
    parts.push(cylGeo(0.014, 0.014, 0.22, sx, y + 0.1, z + depth * 0.18, 'y', 6));
  }
  return parts;
}

/** Rear multi-fin aero diffuser. */
export function buildRearDiffuser({ width = 1.65, y = -0.31, z = -2.14, fins = 5, mats }) {
  const parts = [boxGeo(width, 0.06, 0.32, 0, y, z)];
  for (let i = 0; i < fins; i++) {
    const t = fins === 1 ? 0 : i / (fins - 1) - 0.5;
    parts.push(boxGeo(0.038, 0.14, 0.28, t * width * 0.85, y + 0.05, z - 0.02));
  }
  void mats;
  return parts;
}
