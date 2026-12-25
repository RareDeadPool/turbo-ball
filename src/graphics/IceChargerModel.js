import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTex, speckle } from './TextureFactory.js';

const box = (w, h, d, x, y, z, rx = 0, ry = 0) => new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateY(ry).translate(x, y, z);
const cyl = (r, len, x, y, z, axis = 'z', seg = 20) => {
  const g = new THREE.CylinderGeometry(r, r, len, seg);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  if (axis === 'x') g.rotateZ(Math.PI / 2);
  return g.translate(x, y, z);
};
// Side profile in (z, y), extruded across the car with rounded edges.
function profile(width, draw, bevel = 0.06) {
  const s = new THREE.Shape();
  draw(s);
  return new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelThickness: bevel, bevelSize: bevel * 0.7, bevelSegments: 3, curveSegments: 14 })
    .translate(0, 0, -(width - bevel * 2) / 2).rotateY(-Math.PI / 2);
}
function mesh(parts, mat, parent) {
  const m = new THREE.Mesh(mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p))), mat);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function buildIceCharger({ accentColor = '#4eb2ff' } = {}) {
  const paintTex = canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#5b6068'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1b1d21'; g.fillRect(w * 0.38, 0, w * 0.24, h);
    speckle(g, w, h, 30000, 0.05);
    g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 3;
    for (const y of [0.22, 0.47, 0.63, 0.86]) g.strokeRect(w * 0.08, h * y, w * 0.84, 1);
  }, true);
  const grain = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); speckle(g, w, h, 20000, 0.18, 1); });
  const tread = canvasTex(256, 64, (g) => {
    g.fillStyle = '#888'; g.fillRect(0, 0, 256, 64);
    g.strokeStyle = '#000'; g.lineWidth = 5;
    for (let x = 0; x < 256; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 10, 32); g.lineTo(x, 64); g.stroke(); }
  });
  tread.wrapS = THREE.RepeatWrapping; tread.repeat.x = 3;

  const std = (o) => new THREE.MeshStandardMaterial(o);
  const paint = new THREE.MeshPhysicalMaterial({ map: paintTex, bumpMap: grain, bumpScale: 0.4, metalness: 0.75, roughness: 0.38, clearcoat: 0.35, clearcoatRoughness: 0.3 });
  const black = std({ color: '#101114', roughness: 0.65, metalness: 0.3 });
  const steel = std({ color: '#c3c9d1', roughness: 0.28, metalness: 1 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#0a1218', roughness: 0.04, metalness: 0.4, clearcoat: 1 });
  const lamp = std({ color: '#fff', emissive: '#fff2d0', emissiveIntensity: 3.5 });
  const accent = std({ color: accentColor, emissive: accentColor, emissiveIntensity: 1.8 });
  const brake = std({ color: '#400', emissive: '#ff1818', emissiveIntensity: 1 });
  const reverse = std({ color: '#ddd', emissive: '#fff', emissiveIntensity: 0 });
  const rubber = std({ color: '#15161a', roughness: 0.9, bumpMap: tread, bumpScale: 3 });

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const body = profile(1.84, (s) => {
    s.moveTo(-2.18, -0.3); s.lineTo(-1.84, -0.36);
    s.absarc(-1.36, -0.36, 0.48, Math.PI, 0, true);
    s.lineTo(0.9, -0.38); s.absarc(1.38, -0.36, 0.48, Math.PI, 0, true);
    s.lineTo(2.2, -0.3); s.lineTo(2.24, 0.06);
    s.quadraticCurveTo(1.3, 0.2, 0.55, 0.22); s.lineTo(-1.45, 0.2);
    s.lineTo(-2.2, 0.3); s.closePath();
  });
  // Planar top-down UVs keep the racing stripe centred.
  const p = body.attributes.position, uv = body.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 2 + 0.5, p.getZ(i) / 4.6 + 0.5);
  const cabin = (s) => { s.moveTo(0.58, 0.18); s.lineTo(0.12, 0.6); s.quadraticCurveTo(-0.35, 0.68, -0.72, 0.6); s.lineTo(-1.6, 0.19); s.closePath(); };
  const flares = [];
  for (const x of [-0.95, 0.95]) for (const z of [-1.36, 1.38]) {
    flares.push(new THREE.TorusGeometry(0.49, 0.085, 8, 18, Math.PI).scale(1, 1, 1.8).rotateY(Math.PI / 2).translate(x, -0.34, z));
  }
  mesh([body,
    profile(1.34, (s) => { s.moveTo(0.14, 0.59); s.quadraticCurveTo(-0.35, 0.71, -0.74, 0.6); s.lineTo(-0.7, 0.56); s.lineTo(0.1, 0.56); s.closePath(); }, 0.03),
    box(0.62, 0.09, 1.25, 0, 0.21, 1.18, 0.05),
    box(1.78, 0.06, 0.3, 0, 0.37, -2.08, 0.28),
  ], paint, bodyGroup);
  mesh([profile(1.4, cabin, 0.03)], glass, bodyGroup);

  const dark = [...flares, box(1.6, 0.34, 0.06, 0, -0.1, 2.25), box(1.9, 0.12, 0.16, 0, -0.31, 2.2), box(1.9, 0.12, 0.16, 0, -0.29, -2.2),
    box(0.08, 0.1, 1.7, -0.95, -0.34, 0), box(0.08, 0.1, 1.7, 0.95, -0.34, 0)];
  const metal = [];
  for (const x of [-0.19, 0.19]) {
    dark.push(box(0.2, 0.02, 0.5, x, 0.265, 1.2, 0.05));
    for (let i = 0; i < 5; i++) metal.push(box(0.2, 0.015, 0.025, x, 0.28 - i * 0.004, 1.04 + i * 0.09));
    metal.push(cyl(0.025, 0.05, x * 3, 0.19, 1.85, 'y', 8));
  }
  // Riveted armour frames around the glass
  for (const x of [-0.71, 0.71]) {
    metal.push(box(0.05, 0.05, 0.63, x, 0.39, 0.35, 0.74), box(0.05, 0.05, 1.56, x, 0.23, -0.5), box(0.05, 0.4, 0.06, x, 0.42, -0.42));
    for (let z = -1.2; z <= 0.45; z += 0.18) metal.push(cyl(0.02, 0.06, x * 1.02, 0.23, z, 'x', 6));
  }
  const lights = [], tips = [];
  for (const x of [-0.66, -0.46, 0.46, 0.66]) {
    metal.push(new THREE.TorusGeometry(0.085, 0.016, 6, 18).translate(x, -0.08, 2.29));
    lights.push(cyl(0.072, 0.04, x, -0.08, 2.29));
  }
  // Twin rear-deck turbines
  for (const x of [-0.36, 0.36]) {
    metal.push(cyl(0.17, 0.75, x, 0.4, -1.88), new THREE.TorusGeometry(0.17, 0.035, 8, 20).translate(x, 0.4, -2.27), box(0.1, 0.2, 0.3, x, 0.25, -1.8));
    dark.push(cyl(0.19, 0.2, x, 0.4, -1.55));
    tips.push(cyl(0.11, 0.03, x, 0.4, -2.27));
  }
  mesh(dark, black, bodyGroup);
  mesh(metal, steel, bodyGroup);
  mesh(lights, lamp, bodyGroup);
  mesh([...tips, box(0.03, 0.04, 1.6, -0.94, -0.24, 0), box(0.03, 0.04, 1.6, 0.94, -0.24, 0)], accent, bodyGroup);
  mesh([box(0.55, 0.1, 0.04, -0.55, 0.12, -2.24), box(0.55, 0.1, 0.04, 0.55, 0.12, -2.24)], brake, bodyGroup);
  mesh([box(0.2, 0.07, 0.04, 0, 0.1, -2.24)], reverse, bodyGroup);

  // Plasma afterburner: blue at the nozzle, orange at the tail.
  const flames = new THREE.Group();
  flames.position.set(0, 0.4, -2.3);
  flames.visible = false;
  for (const [r, len, gain] of [[0.2, 2.3, 1.6], [0.1, 1.2, 3]]) {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `varying vec2 vUv; uniform float uTime; void main(){ vUv=uv; vec3 p=position;
        p.xy += vec2(sin(p.z*9.0+uTime*31.0), cos(p.z*7.0+uTime*27.0))*0.05*uv.y;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }`,
      fragmentShader: `varying vec2 vUv; uniform float uTime;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.0),f.x),f.y);}
        void main(){ vec2 q=vec2(vUv.x*14.0, vUv.y*5.0-uTime*11.0); float f=n(q)*0.65+n(q*2.3)*0.35;
          vec3 c=mix(vec3(0.1,0.7,1.0), vec3(1.0,0.35,0.03), smoothstep(0.2,0.65,vUv.y+f*0.25));
          gl_FragColor=vec4(c*${gain.toFixed(1)}, (1.0-vUv.y)*smoothstep(0.15,0.75,f+0.4-vUv.y*0.4)); }`,
    });
    const cones = [-0.36, 0.36].map((x) => new THREE.ConeGeometry(r, len, 20, 10, true).rotateX(-Math.PI / 2).translate(x, 0, -len / 2));
    const m = new THREE.Mesh(mergeGeometries(cones), mat);
    m.onBeforeRender = () => { mat.uniforms.uTime.value = performance.now() / 1000; };
    flames.add(m);
  }
  const boostLight = new THREE.PointLight('#ff8a3a', 0, 14, 1.8);
  boostLight.position.set(0, 0.4, -3);
  bodyGroup.add(flames, boostLight);

  const wheelAssemblies = [], wheelContactOffsets = [];
  for (const [name, x, z] of [['FL', -1, 1.38], ['FR', 1, 1.38], ['RL', -1.02, -1.36], ['RR', 1.02, -1.36]]) {
    const side = Math.sign(x), out = side * 0.18;
    const knuckle = new THREE.Group(), wheelSpin = new THREE.Group();
    knuckle.position.set(x, -0.32, z);
    mesh([new THREE.LatheGeometry([[0.29, -0.18], [0.37, -0.19], [0.402, -0.13], [0.402, 0.13], [0.37, 0.19], [0.29, 0.18]].map((v) => new THREE.Vector2(...v)), 32).rotateZ(Math.PI / 2)], rubber, wheelSpin);
    const rim = [new THREE.TorusGeometry(0.28, 0.025, 8, 32).rotateY(Math.PI / 2).translate(out, 0, 0), cyl(0.07, 0.1, out * 0.8, 0, 0, 'x'),
      cyl(0.29, 0.12, -out * 0.3, 0, 0, 'x', 28).scale(1, 0.62, 0.62)];
    for (let i = 0; i < 10; i++) rim.push(box(0.035, 0.24, 0.035, 0, 0.16, 0).rotateX((i * Math.PI) / 5).translate(out * 0.85, 0, 0));
    mesh(rim, steel, wheelSpin);
    const caliper = new THREE.Mesh(box(0.06, 0.12, 0.2, side * 0.08, 0.16, -0.08), accent);
    knuckle.add(caliper, wheelSpin);
    root.add(knuckle);
    wheelAssemblies.push({ name, isFront: z > 0, baseY: -0.32, baseX: x, baseZ: z, knuckle, wheelSpin });
    wheelContactOffsets.push({ x, y: 0, z });
  }

  return {
    source: 'procedural-ice-muscle', root, bodyGroup, wheelAssemblies, wheelContactOffsets,
    exhaustPositions: [new THREE.Vector3(-0.36, 0.4, -2.35), new THREE.Vector3(0.36, 0.4, -2.35)],
    flames: [flames], boostLight, brakeLightMat: brake, reverseLightMat: reverse,
    dimensions: { width: 2.12, height: 1.36, length: 4.48 },
    ownedMaterials: [paintTex, grain, tread, paint, black, steel, glass, lamp, accent, brake, reverse, rubber],
    hasAnimatedWheels: true,
  };
}
