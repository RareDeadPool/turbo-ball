import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  createArmoredCarPBR,
  createHeatBluedMetalTexture,
  createTireGrittyPBR,
  createBrakeRotorTexture,
  createGalvanizedSteelPBR,
} from './TextureFactory.js';
import { createPerfMeshTexture } from '../scene/PBRTextures.js';

const box = (w, h, d, x, y, z, rx = 0, ry = 0) =>
  new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateY(ry).translate(x, y, z);

const cyl = (r, len, x, y, z, axis = 'z', seg = 20) => {
  const g = new THREE.CylinderGeometry(r, r, len, seg);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  if (axis === 'x') g.rotateZ(Math.PI / 2);
  return g.translate(x, y, z);
};

// Side profile in (z, y), extruded across the car with heavy beveled edges.
function profile(width, draw, bevel = 0.06) {
  const s = new THREE.Shape();
  draw(s);
  return new THREE.ExtrudeGeometry(s, {
    depth: width - bevel * 2,
    bevelThickness: bevel,
    bevelSize: bevel * 0.7,
    bevelSegments: 3,
    curveSegments: 14,
  })
    .translate(0, 0, -(width - bevel * 2) / 2)
    .rotateY(-Math.PI / 2);
}

function mesh(parts, mat, parent, { castShadow = true, receiveShadow = true } = {}) {
  const m = new THREE.Mesh(
    mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p))),
    mat,
  );
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  parent.add(m);
  return m;
}

/**
 * Gritty, battle-worn F8-inspired armored Ice Charger coupe:
 * - 2048x2048 multi-layered steel albedo / roughness (0.25..0.92) / metalness / normal maps
 * - Deep panel seams, weld beads, metallic edge wear, oil blotches & lower-body mud splatter
 * - Chunkier widebody flares with dark shadowed wheel-well inner cavities
 * - Thickened recessed ballistic window armor frames with dense rivets
 * - Matte chunky rubber tires, brake-dusted 10-spoke brushed aluminum rims & slotted rotors
 * - Heat-blued/scorched titanium twin rear turbine exhaust tips & plasma afterburners
 */
export function buildIceCharger({ color = '#146ee0', accentColor = '#4ec0ff', anisotropy = 8 } = {}) {
  const carPBR = createArmoredCarPBR(anisotropy, 2048, color, accentColor);
  const heatTip = createHeatBluedMetalTexture(anisotropy);
  const tirePBR = createTireGrittyPBR(anisotropy);
  const rotorPBR = createBrakeRotorTexture(anisotropy);
  const steelPBR = createGalvanizedSteelPBR(anisotropy);
  const perfMesh = createPerfMeshTexture(anisotropy);

  const std = (o) => new THREE.MeshStandardMaterial(o);
  // roughness: 1.0 & metalness: 1.0 let the rich 2048x2048 maps drive organic breakup!
  const paint = new THREE.MeshPhysicalMaterial({
    map: carPBR.map,
    roughnessMap: carPBR.roughnessMap,
    metalnessMap: carPBR.metalnessMap,
    normalMap: carPBR.normalMap,
    normalScale: new THREE.Vector2(1.85, 1.85),
    roughness: 1.0,
    metalness: 1.0,
    clearcoat: 0.28,
    clearcoatRoughness: 0.42,
    envMapIntensity: 1.38,
  });
  const black = std({
    color: '#101215',
    roughness: 0.86,
    metalness: 0.25,
    normalMap: steelPBR.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
  });
  const wellLiner = std({
    color: '#07080a',
    roughness: 0.97,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const perfGrille = std({
    color: '#5a626d',
    roughness: 0.62,
    metalness: 0.78,
    map: perfMesh.map,
    normalMap: perfMesh.normalMap,
    normalScale: new THREE.Vector2(1.8, 1.8),
  });
  const steel = std({
    color: '#a8b0ba',
    map: steelPBR.map,
    roughnessMap: steelPBR.roughnessMap,
    normalMap: steelPBR.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 1.0,
    metalness: 0.92,
    envMapIntensity: 1.5,
  });
  const rimAlloy = std({
    color: '#9ca4ad',
    roughnessMap: steelPBR.roughnessMap,
    normalMap: steelPBR.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.65,
    metalness: 0.9,
    envMapIntensity: 1.55,
  });
  const rotorMat = std({
    map: rotorPBR.map,
    normalMap: rotorPBR.normalMap,
    normalScale: new THREE.Vector2(1.75, 1.75),
    roughness: 0.36,
    metalness: 0.92,
  });
  const heatMetal = std({
    map: heatTip.map,
    roughnessMap: heatTip.roughnessMap,
    roughness: 1.0,
    metalness: 0.94,
    envMapIntensity: 1.65,
  });
  const sootMat = std({ color: '#09090b', roughness: 0.96, metalness: 0.08 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#081016',
    roughness: 0.14,
    metalness: 0.35,
    clearcoat: 0.92,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.65,
  });
  const lamp = std({ color: '#fff8ea', emissive: '#ffe9b8', emissiveIntensity: 3.4 });
  const accent = std({ color: accentColor, emissive: accentColor, emissiveIntensity: 1.75 });
  const brake = std({ color: '#3a0404', emissive: '#ff1818', emissiveIntensity: 1.0 });
  const reverse = std({ color: '#d0d4d8', emissive: '#ffffff', emissiveIntensity: 0.0 });
  const rubber = std({
    map: tirePBR.map,
    normalMap: tirePBR.normalMap,
    normalScale: new THREE.Vector2(2.2, 2.2),
    roughnessMap: tirePBR.roughnessMap,
    roughness: 1.0,
    metalness: 0.04,
  });

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const body = profile(1.86, (s) => {
    s.moveTo(-2.18, -0.3);
    s.lineTo(-1.84, -0.36);
    s.absarc(-1.36, -0.36, 0.5, Math.PI, 0, true);
    s.lineTo(0.9, -0.38);
    s.absarc(1.38, -0.36, 0.5, Math.PI, 0, true);
    s.lineTo(2.2, -0.3);
    s.lineTo(2.24, 0.06);
    s.quadraticCurveTo(1.3, 0.21, 0.55, 0.23);
    s.lineTo(-1.45, 0.2);
    s.lineTo(-2.2, 0.31);
    s.closePath();
  }, 0.065);

  // Planar/box UVs map center stripe cleanly over hood/roof & push mud/grime onto lower sides!
  const p = body.attributes.position;
  const n = body.attributes.normal;
  const uv = body.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i);
    const py = p.getY(i);
    const pz = p.getZ(i);
    const nx = Math.abs(n.getX(i));
    if (nx > 0.65) {
      // Side doors/rockers: map height to edge mud bands (u near 0 or 1 at bottom y=-0.38)
      const hNorm = THREE.MathUtils.clamp((py + 0.38) / 0.72, 0, 1);
      const u = px >= 0 ? 0.99 - hNorm * 0.28 : 0.01 + hNorm * 0.28;
      uv.setXY(i, u, (pz + 2.3) / 4.6);
    } else {
      uv.setXY(i, px / 2.05 + 0.5, pz / 4.6 + 0.5);
    }
  }

  const cabin = (s) => {
    s.moveTo(0.56, 0.18);
    s.lineTo(0.11, 0.59);
    s.quadraticCurveTo(-0.35, 0.67, -0.72, 0.59);
    s.lineTo(-1.58, 0.19);
    s.closePath();
  };

  // Chunkier widebody fender flares + bolted arch lip rivets + dark wheel-well cavity tubs!
  const flares = [];
  const wheelWells = [];
  const archRivets = [];
  for (const x of [-0.96, 0.96]) {
    const sx = Math.sign(x);
    for (const z of [-1.36, 1.38]) {
      flares.push(
        new THREE.TorusGeometry(0.51, 0.105, 10, 22, Math.PI)
          .scale(1.15, 1.0, 1.85)
          .rotateY(Math.PI / 2)
          .translate(x, -0.34, z),
      );
      // Dark shadowed recessed wheel-well cavity behind tire (blocks sky/grass peek-through!)
      const tub = new THREE.CylinderGeometry(0.495, 0.495, 0.48, 20, 1, true, 0, Math.PI)
        .rotateZ(Math.PI / 2)
        .rotateY(Math.PI / 2)
        .translate(sx * 0.78, -0.33, z);
      wheelWells.push(tub);
      // Inner flat wheel-well bulkhead wall
      wheelWells.push(box(0.05, 0.62, 1.02, sx * 0.58, -0.22, z));

      // Visible steel fender flare bolts
      for (let i = 0; i <= 5; i++) {
        const ang = (i / 5) * Math.PI;
        const rz = z + Math.cos(ang) * 0.55;
        const ry = -0.34 + Math.sin(ang) * 0.55;
        archRivets.push(cyl(0.024, 0.06, x + sx * 0.1, ry, rz, 'x', 6));
      }
    }
  }

  mesh([
    body,
    profile(1.36, (s) => {
      s.moveTo(0.14, 0.59);
      s.quadraticCurveTo(-0.35, 0.72, -0.74, 0.6);
      s.lineTo(-0.7, 0.55);
      s.lineTo(0.1, 0.55);
      s.closePath();
    }, 0.032),
    box(0.64, 0.095, 1.28, 0, 0.21, 1.18, 0.05),
    box(1.82, 0.065, 0.34, 0, 0.38, -2.08, 0.3),
  ], paint, bodyGroup);

  // Recessed ballistic glass canopy (tucked inside thicker beveled armor frames!)
  mesh([profile(1.31, cabin, 0.025)], glass, bodyGroup);
  // Shadowed wheel-well cavities & underbody belly pan
  mesh([...wheelWells, box(1.56, 0.08, 4.1, 0, -0.37, 0)], wellLiner, bodyGroup, { castShadow: false });

  const dark = [
    ...flares,
    box(1.94, 0.14, 0.22, 0, -0.32, 2.18), // heavy front chin splitter
    box(1.94, 0.16, 0.24, 0, -0.3, -2.18), // heavy rear diffuser apron
    box(0.11, 0.12, 1.76, -0.96, -0.34, 0),
    box(0.11, 0.12, 1.76, 0.96, -0.34, 0),
  ];
  const grilles = [
    box(1.62, 0.32, 0.07, 0, -0.09, 2.255), // front perforated honeycomb radiator grille
    box(0.06, 0.2, 0.58, -0.95, 0.02, -0.46), // left intake vent
    box(0.06, 0.2, 0.58, 0.95, 0.02, -0.46), // right intake vent
    box(1.18, 0.15, 0.06, 0, 0.04, -2.23), // rear diffuser vent
  ];
  const metal = [...archRivets];

  for (const x of [-0.19, 0.19]) {
    dark.push(box(0.21, 0.022, 0.52, x, 0.268, 1.2, 0.05));
    for (let i = 0; i < 6; i++) {
      metal.push(box(0.21, 0.017, 0.026, x, 0.282 - i * 0.004, 1.02 + i * 0.082));
    }
    metal.push(cyl(0.026, 0.055, x * 3, 0.19, 1.85, 'y', 8));
  }

  // Thickened beveled riveted steel window armor frames (F8 Ice Charger style!)
  for (const x of [-0.715, 0.715]) {
    const sx = Math.sign(x);
    dark.push(
      box(0.09, 0.085, 0.68, x, 0.39, 0.34, 0.74), // A-pillar armor surround
      box(0.09, 0.08, 1.62, x, 0.225, -0.5), // bottom sill armor bar
      box(0.09, 0.44, 0.095, x, 0.415, -0.42), // B-pillar armor bar
      box(0.09, 0.085, 0.88, x, 0.41, -1.12, -0.45), // C-pillar armor louver bar
      box(0.075, 0.07, 0.9, x, 0.61, -0.32), // upper drip rail armor
    );
    metal.push(
      box(0.055, 0.048, 0.64, x + sx * 0.03, 0.39, 0.35, 0.74),
      box(0.055, 0.045, 1.58, x + sx * 0.03, 0.23, -0.5),
      box(0.055, 0.4, 0.058, x + sx * 0.03, 0.42, -0.42),
    );
    // Dense steel rivets down armor window surrounds
    for (let z = -1.25; z <= 0.48; z += 0.15) {
      metal.push(cyl(0.022, 0.065, x + sx * 0.045, 0.23, z, 'x', 6));
    }
    for (let y = 0.28; y <= 0.58; y += 0.1) {
      metal.push(cyl(0.02, 0.065, x + sx * 0.045, y, -0.42, 'x', 6));
    }
  }
  // Windshield visor armor strip & rear louver slats
  dark.push(box(1.38, 0.08, 0.11, 0, 0.585, 0.13));
  for (let i = 0; i < 4; i++) {
    dark.push(box(1.26, 0.024, 0.12, 0, 0.5 - i * 0.08, -0.82 - i * 0.18, -0.18));
  }

  // Quad halo LED headlights inside deep steel bezels
  const lights = [];
  for (const x of [-0.66, -0.46, 0.46, 0.66]) {
    metal.push(new THREE.TorusGeometry(0.09, 0.02, 8, 18).translate(x, -0.08, 2.295));
    lights.push(cyl(0.072, 0.04, x, -0.08, 2.29));
  }

  // Twin rear-deck turbines with heat-blued scorched titanium tips & soot-blackened inner rings!
  const heatTips = [];
  const sootRings = [];
  const nozzleGlow = [];
  for (const x of [-0.36, 0.36]) {
    metal.push(cyl(0.175, 0.62, x, 0.4, -1.78), box(0.12, 0.22, 0.34, x, 0.25, -1.8));
    dark.push(cyl(0.195, 0.22, x, 0.4, -1.52));
    // Heat-blued titanium outer nozzle sleeve
    heatTips.push(
      new THREE.CylinderGeometry(0.19, 0.175, 0.36, 22, 1, true)
        .rotateX(Math.PI / 2)
        .translate(x, 0.4, -2.14),
    );
    // Soot-blackened thick inner exhaust lip
    sootRings.push(
      new THREE.TorusGeometry(0.176, 0.032, 8, 22).translate(x, 0.4, -2.31),
      cyl(0.148, 0.08, x, 0.4, -2.28),
    );
    // Inner glowing turbine pilot core
    nozzleGlow.push(cyl(0.095, 0.03, x, 0.4, -2.315));
  }

  mesh(dark, black, bodyGroup);
  mesh(grilles, perfGrille, bodyGroup);
  mesh(metal, steel, bodyGroup);
  mesh(heatTips, heatMetal, bodyGroup);
  mesh(sootRings, sootMat, bodyGroup);
  mesh(lights, lamp, bodyGroup);
  mesh([
    ...nozzleGlow,
    box(0.03, 0.04, 1.62, -0.96, -0.24, 0),
    box(0.03, 0.04, 1.62, 0.96, -0.24, 0),
  ], accent, bodyGroup);
  mesh([
    box(0.56, 0.1, 0.045, -0.56, 0.12, -2.24),
    box(0.56, 0.1, 0.045, 0.56, 0.12, -2.24),
  ], brake, bodyGroup);
  mesh([box(0.2, 0.07, 0.045, 0, 0.1, -2.24)], reverse, bodyGroup);

  // Plasma afterburner: blue at the nozzle, orange at the tail.
  const flames = new THREE.Group();
  flames.position.set(0, 0.4, -2.34);
  flames.visible = false;
  const flameMats = [];
  for (const [r, len, gain] of [[0.2, 2.35, 1.7], [0.1, 1.25, 3.1]]) {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `varying vec2 vUv; uniform float uTime; void main(){ vUv=uv; vec3 p=position;
        p.xy += vec2(sin(p.z*9.0+uTime*31.0), cos(p.z*7.0+uTime*27.0))*0.05*uv.y;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }`,
      fragmentShader: `varying vec2 vUv; uniform float uTime;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.0),f.x),f.y);}
        void main(){ vec2 q=vec2(vUv.x*14.0, vUv.y*5.0-uTime*11.0); float f=n(q)*0.65+n(q*2.3)*0.35;
          vec3 c=mix(vec3(0.1,0.72,1.0), vec3(1.0,0.34,0.03), smoothstep(0.2,0.65,vUv.y+f*0.25));
          gl_FragColor=vec4(c*${gain.toFixed(1)}, (1.0-vUv.y)*smoothstep(0.15,0.75,f+0.4-vUv.y*0.4)); }`,
    });
    flameMats.push(mat);
    const cones = [-0.36, 0.36].map((x) =>
      new THREE.ConeGeometry(r, len, 20, 10, true).rotateX(-Math.PI / 2).translate(x, 0, -len / 2),
    );
    const m = new THREE.Mesh(mergeGeometries(cones), mat);
    m.onBeforeRender = () => { mat.uniforms.uTime.value = performance.now() / 1000; };
    flames.add(m);
  }
  const boostLight = new THREE.PointLight('#ff8a3a', 0, 16, 1.8);
  boostLight.position.set(0, 0.4, -3.0);
  bodyGroup.add(flames, boostLight);

  // Heavy articulated wheels: matte chunky rubber, brake-dusted aluminum 10-spoke rims & slotted rotors!
  const wheelAssemblies = [];
  const wheelContactOffsets = [];
  for (const [name, x, z] of [
    ['FL', -1.0, 1.38],
    ['FR', 1.0, 1.38],
    ['RL', -1.02, -1.36],
    ['RR', 1.02, -1.36],
  ]) {
    const side = Math.sign(x);
    const out = side * 0.18;
    const knuckle = new THREE.Group();
    const wheelSpin = new THREE.Group();
    knuckle.position.set(x, -0.32, z);

    mesh([
      new THREE.LatheGeometry(
        [[0.285, -0.185], [0.368, -0.195], [0.402, -0.13], [0.402, 0.13], [0.368, 0.195], [0.285, 0.185]].map(
          (v) => new THREE.Vector2(...v),
        ),
        32,
      ).rotateZ(Math.PI / 2),
    ], rubber, wheelSpin);

    const rim = [
      new THREE.TorusGeometry(0.28, 0.028, 8, 32).rotateY(Math.PI / 2).translate(out, 0, 0),
      cyl(0.072, 0.11, out * 0.78, 0, 0, 'x'),
    ];
    for (let i = 0; i < 10; i++) {
      rim.push(box(0.036, 0.24, 0.036, 0, 0.16, 0).rotateX((i * Math.PI) / 5).translate(out * 0.85, 0, 0));
    }
    mesh(rim, rimAlloy, wheelSpin);

    // Visible slotted brushed-steel brake rotor tucked behind the spokes
    mesh([cyl(0.215, 0.045, out * 0.25, 0, 0, 'x', 28)], rotorMat, wheelSpin);

    const caliper = new THREE.Mesh(box(0.07, 0.13, 0.21, side * 0.09, 0.16, -0.08), accent);
    knuckle.add(caliper, wheelSpin);
    root.add(knuckle);

    wheelAssemblies.push({ name, isFront: z > 0, baseY: -0.32, baseX: x, baseZ: z, knuckle, wheelSpin });
    wheelContactOffsets.push({ x, y: 0, z });
  }

  return {
    source: 'procedural-ice-muscle-gritty',
    root,
    bodyGroup,
    wheelAssemblies,
    wheelContactOffsets,
    exhaustPositions: [new THREE.Vector3(-0.36, 0.4, -2.35), new THREE.Vector3(0.36, 0.4, -2.35)],
    flames: [flames],
    boostLight,
    brakeLightMat: brake,
    reverseLightMat: reverse,
    dimensions: { width: 2.16, height: 1.4, length: 4.5 },
    ownedMaterials: [
      carPBR.map,
      carPBR.roughnessMap,
      carPBR.metalnessMap,
      carPBR.normalMap,
      heatTip.map,
      heatTip.roughnessMap,
      tirePBR.map,
      tirePBR.normalMap,
      tirePBR.roughnessMap,
      rotorPBR.map,
      rotorPBR.normalMap,
      steelPBR.map,
      steelPBR.normalMap,
      steelPBR.roughnessMap,
      perfMesh.map,
      perfMesh.normalMap,
      paint,
      black,
      wellLiner,
      perfGrille,
      steel,
      rimAlloy,
      rotorMat,
      heatMetal,
      sootMat,
      glass,
      lamp,
      accent,
      brake,
      reverse,
      rubber,
      ...flameMats,
    ],
    hasAnimatedWheels: true,
  };
}
