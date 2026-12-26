import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as TX from './GarageTextures.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const HALF = 9.2, FLOOR = -0.09;

export function buildGarageShowroom() {
  const mobile = window.matchMedia?.('(pointer: coarse)').matches;
  const group = new THREE.Group();
  group.name = 'garageSceneGroup';
  group.visible = false;
  const turntable = new THREE.Group();          // holds only the car; deck stays still
  group.add(turntable);

  const floor = TX.floorSet(mobile ? 1024 : 2048), deck = TX.deckSet(), brick = TX.brickSet();
  const hud = TX.telemetry();
  brick.map.repeat.set(7, 1.3); brick.normal.repeat.set(7, 1.3);
  const std = (color, roughness = 0.6, metalness = 0.4, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const led = (color, i) => std(color, 0.3, 0, { emissive: color, emissiveIntensity: i });
  const basic = (map, extra = {}) => new THREE.MeshBasicMaterial({ map, toneMapped: false, ...extra });
  const M = {
    floor: new THREE.MeshPhysicalMaterial({ map: floor.map, roughnessMap: floor.rough, normalMap: floor.normal, roughness: 1, clearcoat: 0.35, clearcoatRoughness: 1, clearcoatRoughnessMap: floor.rough, envMapIntensity: 1.4 }),
    deck: std('#ffffff', 0.75, 0.82, { map: deck.map, roughnessMap: deck.rough, normalMap: deck.normal }),
    brick: std('#ffffff', 0.9, 0.05, { map: brick.map, normalMap: brick.normal }),
    concrete: std('#ffffff', 0.9, 0.08, { map: TX.concreteTex() }),
    steel: std('#20242b', 0.5, 0.8), blue: std('#2b3a4c', 0.5, 0.7), chrome: std('#b8c0c8', 0.22, 1),
    rubber: std('#0d0e10', 0.85, 0), red: std('#8F1D1D', 0.45, 0.55), card: std('#8a6a45', 0.9, 0),
    roof: std('#181310', 0.85, 0.2), white: std('#b9b5ad', 0.7, 0.2),
    ice: led('#8AE8FF', 2.2), frame: led('#7CE4FF', 1.9), panel: led('#F2F8FF', 2.5), amber: led('#D98A36', 0.5),
    stadium: basic(TX.stadiumTex()), hud: basic(hud.texture),
    glass: new THREE.MeshPhysicalMaterial({ color: '#7fb4d0', transparent: true, opacity: 0.1, roughness: 0.08, metalness: 0, depthWrite: false }),
    poster1: basic(TX.posterTex('MY GARAGE', '#c9b183'), { color: '#777777' }),
    poster2: basic(TX.posterTex('SPEED SERVICE', '#a8492f'), { color: '#777777' }),
  };

  // Static geometry is bucketed by material, then merged: one draw call per material.
  const bins = new Map();
  const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(1, 1, 1)));
    if (!bins.has(mat)) bins.set(mat, []);
    bins.get(mat).push(g);
  };
  const box = (mat, w, h, d, x, y, z, ry = 0) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, 0, ry);
  const cyl = (mat, r, h, x, y, z, seg = 16) => add(new THREE.CylinderGeometry(r, r, h, seg), mat, x, y, z);
  const beam = (mat, a, b, t = 0.08) => {
    const d = b.clone().sub(a);
    const g = new THREE.BoxGeometry(t, t, d.length());
    g.lookAt(d.normalize());
    const m = a.clone().add(b).multiplyScalar(0.5);
    add(g, mat, m.x, m.y, m.z);
  };
  const tube = (mat, pts, r) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, r, 6), mat);

  // ---- Floor + octagonal deck (deck top = y 0, where the car sits)
  const O = Math.PI / 8;
  add(new THREE.PlaneGeometry(HALF * 2, HALF * 2), M.floor, 0, FLOOR, 0, -Math.PI / 2);
  add(new THREE.CylinderGeometry(3.06, 3.14, 0.088, 8), M.steel, 0, -0.046, 0, 0, O);
  add(new THREE.CircleGeometry(2.7, 8, O), M.deck, 0, 0, 0, -Math.PI / 2);
  add(new THREE.RingGeometry(2.71, 2.79, 8, 1, O), M.ice, 0, 0.001, 0, -Math.PI / 2);
  add(new THREE.RingGeometry(3.0, 3.025, 8, 1, O), M.amber, 0, 0.001, 0, -Math.PI / 2);
  for (let i = 0; i < 8; i++) {
    const a = O + (i * Math.PI) / 4;
    for (const d of [-0.07, 0.07]) cyl(M.chrome, 0.025, 0.012, Math.cos(a + d / 2.9) * 2.9, 0.002, Math.sin(a + d / 2.9) * 2.9, 8);
  }

  // ---- Walls: brick below, poured concrete above, I-beams
  for (const [x, z, ry] of [[-HALF, 0, Math.PI / 2], [HALF, 0, -Math.PI / 2], [0, -HALF, 0], [0, HALF, Math.PI]]) {
    add(new THREE.PlaneGeometry(HALF * 2, 3.6), M.brick, x, FLOOR + 1.8, z, 0, ry);
    add(new THREE.PlaneGeometry(HALF * 2, 4.8), M.concrete, x, 5.9, z, 0, ry);
    box(M.steel, HALF * 2, 0.22, 0.18, x * 0.99, 3.6, z * 0.99, ry);
    box(M.steel, HALF * 2, 0.26, 0.2, x * 0.99, 6.15, z * 0.99, ry);
  }

  // ---- Telemetry trapezoid (bottom 6.8, top 4.4, height 4.4)
  const Z = -HALF + 0.12;
  const trap = new THREE.ShapeGeometry(new THREE.Shape([[-3.4, 0], [3.4, 0], [2.2, 4.4], [-2.2, 4.4]].map(([x, y]) => new THREE.Vector2(x, y))));
  const uv = trap.attributes.uv, p = trap.attributes.position;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + 3.4) / 6.8, p.getY(i) / 4.4);
  add(trap.clone(), M.hud, 0, 0, Z);
  add(trap, M.glass, 0, 0, Z + 0.08);
  const corners = [V(-3.4, 0, Z), V(-2.2, 4.4, Z), V(2.2, 4.4, Z), V(3.4, 0, Z)];
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % 4];
    beam(M.steel, a.clone().setZ(Z + 0.1), b.clone().setZ(Z + 0.1), 0.24);
    beam(M.frame, V(a.x * 0.93, a.y * 0.95 + 0.12, Z + 0.14), V(b.x * 0.93, b.y * 0.95 + 0.12, Z + 0.14), 0.035);
  });
  for (const x of [-0.95, 0.95]) box(M.steel, 0.07, 4.4, 0.1, x, 2.2, Z + 0.12);

  // ---- Stadium windows with rounded LED frames: [x,y] corners, then wall placement
  const windowAt = (pts, x, z, ry) => {
    const pts3 = pts.map(([u, v]) => V(u, v, 0.08));
    const path = new THREE.CurvePath();
    const n = pts3.length;
    for (let i = 0; i < n; i++) {
      const a = pts3[i], b = pts3[(i + 1) % n], c = pts3[(i + 2) % n];
      path.add(new THREE.LineCurve3(a.clone().lerp(b, 0.08), a.clone().lerp(b, 0.92)));
      path.add(new THREE.QuadraticBezierCurve3(a.clone().lerp(b, 0.92), b, b.clone().lerp(c, 0.08)));
    }
    const pane = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(u, v))));
    const q = pane.attributes.position, t = pane.attributes.uv;
    for (let i = 0; i < q.count; i++) t.setXY(i, (q.getX(i) + 2.4) / 4.8, (q.getY(i) - 0.4) / 3.2);
    add(pane, M.stadium, x, 0, z, 0, ry);
    add(new THREE.TubeGeometry(path, 160, 0.12, 6), M.steel, x, 0, z, 0, ry);
    const inner = new THREE.TubeGeometry(path, 160, 0.035, 6); inner.translate(0, 0, 0.12);
    add(inner, M.frame, x, 0, z, 0, ry);
  };
  windowAt([[-2.3, 3.6], [-1.1, 0.4], [1.3, 0.4], [2.2, 3.6]], -4.95, -HALF + 0.03, 0);
  windowAt([[-2.2, 3.6], [-1.3, 0.4], [1.1, 0.4], [2.3, 3.6]], 4.95, -HALF + 0.03, 0);
  windowAt([[-1.9, 3.5], [-1.2, 0.5], [1.2, 0.5], [1.9, 3.5]], HALF - 0.03, -6.2, -Math.PI / 2);

  // ---- Overhead box-truss LED rig, chains, cables
  const S = 2.3, sq = [[-S, -S], [S, -S], [S, S], [-S, S]];
  sq.forEach(([x, z], i) => {
    const [x2, z2] = sq[(i + 1) % 4];
    for (const y of [4.3, 4.7]) beam(M.steel, V(x, y, z), V(x2, y, z2));
    for (let j = 0; j < 8; j++) {
      const at = (f, y) => V(x + (x2 - x) * f, y, z + (z2 - z) * f);
      beam(M.steel, at(j / 8, j % 2 ? 4.7 : 4.3), at((j + 1) / 8, j % 2 ? 4.3 : 4.7), 0.035);
    }
    for (const f of [0.27, 0.73]) box(M.panel, Math.abs(x2 - x) * 0.42 + 0.3, 0.05, Math.abs(z2 - z) * 0.42 + 0.3, x + (x2 - x) * f, 4.23, z + (z2 - z) * f);
    cyl(M.steel, 0.022, 2.4, x, 5.9, z, 6);
    tube(M.rubber, [V(x, 4.35, z), V(x * 1.08, 3.75, z * 0.85), V(x * 0.95, 4.3, z * 0.65)], 0.018);
  });

  // ---- Warren roof trusses + corrugated deck
  for (const z of [-7.5, -3.75, 0, 3.75, 7.5]) {
    const top = (x) => 8.2 - (Math.abs(x) / HALF) * 1.7;
    beam(M.roof, V(-HALF, 6.5, z), V(HALF, 6.5, z), 0.16);
    for (let i = 0; i < 8; i++) {
      const x = -HALF + i * 2.3, n = x + 2.3;
      beam(M.roof, V(x, top(x), z), V(n, top(n), z), 0.14);
      beam(M.roof, V(x, 6.5, z), V(x + 1.15, top(x + 1.15), z));
      beam(M.roof, V(x + 1.15, top(x + 1.15), z), V(n, 6.5, z));
    }
  }
  for (const s of [-1, 1]) for (let x = 0.2; x < HALF; x += 0.4) beam(M.roof, V(s * x, 8.32 - (x / HALF) * 1.7, -HALF), V(s * x, 8.32 - (x / HALF) * 1.7, HALF), 0.3);

  // ---- Props (all beyond the 5.5 m clear radius)
  const tire = (x, y, z, ry, rim = false) => {
    add(new THREE.TorusGeometry(0.34, 0.14, 10, 24), M.rubber, x, y, z, 0, ry);
    if (!rim) return;
    add(new THREE.TorusGeometry(0.22, 0.03, 6, 24), M.chrome, x, y, z, 0, ry);
    for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.045, 0.44, 0.04), M.chrome, x, y, z, 0, ry, (i * Math.PI) / 5);
  };
  const rack = (x, z) => {                       // 3.2 m wide, along a side wall
    for (const dz of [-1.6, 0, 1.6]) for (const dx of [-0.35, 0.35]) box(M.blue, 0.07, 2.4, 0.07, x + dx, FLOOR + 1.2, z + dz);
    for (const y of [0.15, 1.15, 2.25]) box(M.blue, 0.8, 0.06, 3.3, x, y, z);
    for (let i = 0; i < 7; i++) tire(x, 0.66, z - 1.35 + i * 0.3, 0);
    for (let i = 0; i < 3; i++) box(M.card, 0.6, 0.45, 0.55, x, 1.41, z - 1.2 + i * 0.65);
    box(M.red, 0.45, 0.2, 0.9, x, 1.29, z + 1);
    tire(x, 2.76, z - 1, Math.PI / 2, true); tire(x, 2.76, z, Math.PI / 2, true);
    box(M.card, 0.6, 0.55, 0.7, x, 2.56, z + 1);
  };
  rack(-8.6, -3.2); rack(8.6, -2.6); rack(8.6, 1);
  const cabinet = (x, z, s = 1) => {             // drawers face the centre
    const f = -Math.sign(x);
    box(M.red, 0.75 * s, 1.25 * s, 1.3 * s, x, FLOOR + 0.14 + 0.625 * s, z);
    for (let i = 0; i < 6; i++) box(M.chrome, 0.04, 0.035, 1.1 * s, x + f * 0.39 * s, FLOOR + (0.34 + i * 0.18) * s, z);
    for (const dx of [-0.28, 0.28]) for (const dz of [-0.52, 0.52]) cyl(M.rubber, 0.08, 0.13, x + dx * s, FLOOR + 0.07, z + dz * s, 10);
  };
  cabinet(-7.4, 0.8); cabinet(7.6, 3.6); cabinet(7.9, -8.3, 0.75);
  for (const [x, z, m] of [[-8.3, -6.2, M.blue], [-8.4, -7, M.steel], [8.3, -4.9, M.red]]) {
    cyl(m, 0.34, 0.95, x, FLOOR + 0.48, z);
    for (const y of [0.1, 0.45, 0.8]) cyl(M.white, 0.352, y === 0.45 ? 0.18 : 0.03, x, y, z);
  }
  for (const [x, z] of [[-6.7, -5], [6.9, -1]]) {          // jack stand + floor jack
    add(new THREE.CylinderGeometry(0.06, 0.24, 0.42, 4), M.red, x, FLOOR + 0.21, z);
    box(M.red, 0.85, 0.16, 0.36, x, 0.04, z + 0.9);
    beam(M.steel, V(x, 0.1, z + 1.2), V(x, 0.85, z + 1.9), 0.04);
  }
  tire(7.1, 0.02, 1.9, 1.2, true);
  const g = FLOOR + 0.04;
  for (const k of [0, 0.35]) tube(M.rubber, [V(-8.2, 0.2, -3 + k), V(-6.8, g, -2 + k), V(-5.6, g, -2.7 + k), V(-4.3, g, -0.8 + k), V(-3.05, g, -0.9 + k)], 0.038);
  add(new THREE.PlaneGeometry(1.4, 1.75), M.poster1, -HALF + 0.02, 2.9, 2.6, 0, Math.PI / 2);
  add(new THREE.PlaneGeometry(1.2, 1.5), M.poster2, HALF - 0.02, 2.9, 2.8, 0, -Math.PI / 2);

  for (const [mat, geos] of bins) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
    mesh.receiveShadow = true;
    mesh.castShadow = [M.red, M.blue, M.rubber].includes(mat);
    group.add(mesh);
    geos.forEach((x) => x.dispose());
  }

  // ---- Contact shadow + haze cones + dust
  const sc = document.createElement('canvas'); sc.width = sc.height = 256;
  const s2 = sc.getContext('2d'), rg = s2.createRadialGradient(128, 128, 10, 128, 128, 128);
  rg.addColorStop(0, 'rgba(0,0,0,.65)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); s2.fillStyle = rg; s2.fillRect(0, 0, 256, 256);
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(3, 5), new THREE.MeshBasicMaterial({ map: TX.toTex(sc), transparent: true, depthWrite: false }));
  contact.rotation.x = -Math.PI / 2; contact.position.y = 0.004;
  turntable.add(contact);                        // turns with the car

  const hazeGeo = mergeGeometries([[0, -S], [S, 0], [0, S], [-S, 0]].map(([x, z]) => new THREE.CylinderGeometry(0.3, 0.9, 2.6, 24, 1, true).translate(x, 2.9, z)));
  const haze = new THREE.Mesh(hazeGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 n; varying vec3 v; varying float h; void main(){ vec4 m = modelViewMatrix*vec4(position,1.); n = normalMatrix*normal; v = -m.xyz; h = uv.y; gl_Position = projectionMatrix*m; }',
    fragmentShader: 'varying vec3 n; varying vec3 v; varying float h; void main(){ float f = pow(abs(dot(normalize(n),normalize(v))),3.); gl_FragColor = vec4(.75,.86,1., f*h*h*.07); }',
  }));
  group.add(haze);

  const dustPos = new Float32Array(180 * 3);
  for (let i = 0; i < 180; i++) dustPos.set([(Math.random() - 0.5) * 5, 0.5 + Math.random() * 3.6, (Math.random() - 0.5) * 5], i * 3);
  const dustGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: '#dcecff', size: 0.018, transparent: true, opacity: 0.55, depthWrite: false }));
  group.add(dust);

  // ---- Lighting (neutral key on the car, colour kept to the perimeter)
  const keyLight = new THREE.SpotLight('#F5F8FF', 102, 24, Math.PI * 0.3, 0.6, 1.3);
  keyLight.position.set(0.8, 6, 1.6);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.setScalar(mobile ? 1024 : 2048);
  keyLight.shadow.bias = -0.0003;
  const point = (color, i, x, y, z, d = 12) => { const l = new THREE.PointLight(color, i, d, 1.8); l.position.set(x, y, z); group.add(l); return l; };
  group.add(new THREE.HemisphereLight('#b4cce6', '#1a1410', 0.22), keyLight, keyLight.target);
  point('#5AC8FA', 22, -4.8, 2.2, -7); point('#5AC8FA', 22, 4.8, 2.2, -7);
  point('#FF7A1A', 8, 0, 0.3, -7.6, 8);
  const boostA = point('#FF7A1A', 0, -0.6, 0.55, -2.8, 8);
  const boostB = point('#3aa8ff', 0, 0.6, 0.55, -2.8, 8);

  // ---- Garage reflections + fog, applied only while the garage is shown
  let renderer = null, scene = null, envRT = null, saved = null;
  const probe = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  probe.frustumCulled = false;
  probe.onBeforeRender = (r, s) => { renderer = r; scene = s; };
  group.add(probe);

  function buildEnv() {
    const env = new THREE.Scene();
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const block = (color, k, sx, sy, sz, x, y, z, side = THREE.FrontSide) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side }));
      m.scale.set(sx, sy, sz); m.position.set(x, y, z); env.add(m);
    };
    block('#0c0e12', 1, 20, 10, 20, 0, 3, 0, THREE.BackSide);
    for (const [x, z] of [[0, -S], [0, S]]) block('#F2F8FF', 6, 4, 0.1, 0.5, x, 4.2, z);
    for (const [x, z] of [[-S, 0], [S, 0]]) block('#F2F8FF', 6, 0.5, 0.1, 4, x, 4.2, z);
    for (const x of [-5, 0, 5]) block('#7CE4FF', 1.8, 3.4, 2.6, 0.1, x, 2, -9);
    block('#FF8C2E', 2.5, 6, 0.25, 0.1, 0, 0.1, -8.8);
    const pm = new THREE.PMREMGenerator(renderer);
    envRT = pm.fromScene(env, 0.04);
    pm.dispose(); geo.dispose();
    env.children.forEach((m) => m.material.dispose());
  }

  function release() {
    if (!saved) return;
    scene.environment = saved.environment;
    scene.fog = saved.fog;
    saved = null;
  }

  let t = 0;
  return {
    group,
    turntable,
    keyLight,
    release,
    setCar: (name, cls) => hud.draw(name, cls),
    update(dt, boost = false) {
      if (renderer && !saved) {
        if (!envRT) buildEnv();
        saved = { environment: scene.environment, fog: scene.fog };
        scene.environment = envRT.texture;
        scene.fog = new THREE.FogExp2('#070A0F', 0.018);
      }
      t += dt;
      dust.rotation.y += dt * 0.02;
      dust.position.y = Math.sin(t * 0.3) * 0.08;
      boostA.intensity = boost ? 16 + Math.random() * 8 : 0;
      boostB.intensity = boost ? 12 + Math.random() * 6 : 0;
    },
    dispose() {
      release();
      envRT?.dispose();
      group.traverse((o) => {
        o.geometry?.dispose();
        if (!o.material) return;
        for (const v of Object.values(o.material)) if (v?.isTexture) v.dispose();
        o.material.dispose();
      });
      group.removeFromParent();
    },
  };
}
