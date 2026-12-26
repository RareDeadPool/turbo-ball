import * as THREE from 'three';

const VERT = `varying vec3 vW; varying vec2 vUv;
void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

const WALL = `uniform vec3 uP[5]; uniform float uTime; uniform vec2 uGoal; varying vec3 vW;
float hex(vec2 p){ vec2 s = vec2(1.0,1.732);
  vec2 a = mod(p,s)-s*0.5, b = mod(p-s*0.5,s)-s*0.5;
  vec2 g = abs(dot(a,a) < dot(b,b) ? a : b);
  return smoothstep(0.42,0.49,max(dot(g,s*0.5),g.x)); }
void main(){
  vec3 n = normalize(cross(dFdx(vW),dFdy(vW)));
  bool endWall = abs(n.z) > 0.5;
  if (endWall && abs(vW.x) < uGoal.x && vW.y < uGoal.y) discard;
  float hit = 0.0;
  for(int i=0;i<5;i++) hit += 1.0 - smoothstep(2.0,8.0,distance(vW,uP[i]));
  float fres = pow(1.0 - abs(dot(n,normalize(cameraPosition - vW))), 3.0);
  float h = hex(vec2(endWall ? vW.x : vW.z, vW.y + uTime*0.4) * 0.6);
  vec3 col = mix(vec3(0.32,0.78,1.0), vec3(0.88,0.96,1.0), clamp(fres * 1.4, 0.0, 1.0));
  gl_FragColor = vec4(col * 2.8, h * (hit*0.85 + fres*0.09) + fres*0.035);
}`;

const additive = (opts) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...opts,
});

/** Visual-only arena effects. Reads game state and never writes to physics. */
export class ArenaVFX {
  constructor(arena, floodlights = []) {
    this.arena = arena;
    this.group = new THREE.Group();
    this.group.name = 'arena-vfx';
    const { width: W, length: L, height: H } = arena;
    const R = arena.cornerRadius ?? arena.floorCurveRadius ?? 12;

    this.wallMat = additive({
      vertexShader: VERT, fragmentShader: WALL,
      uniforms: {
        uP: { value: [0, 1, 2, 3, 4].map(() => new THREE.Vector3(0, -99, 0)) },
        uTime: { value: 0 },
        uGoal: { value: new THREE.Vector2((arena.goalWidth ?? 20) / 2, arena.goalHeight ?? 8) },
      },
    });
    const wall = (len, x, z, ry) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len, H - 6), this.wallMat);
      m.position.set(x, (H - 6) / 2, z);
      m.rotation.y = ry;
      this.group.add(m);
    };
    for (const s of [-1, 1]) {
      wall(L - 2 * R, s * (W / 2 - 0.05), 0, Math.PI / 2);
      wall(W - 2 * R, 0, s * (L / 2 - 0.05), 0);
    }

    // Floodlight cones: apex at the lamp, fading towards the pitch.
    const coneMat = additive({
      vertexShader: VERT,
      fragmentShader: `varying vec2 vUv; void main(){ gl_FragColor = vec4(1.0,0.9,0.7, 0.07*vUv.y*vUv.y); }`,
    });
    const down = new THREE.Vector3(0, -1, 0);
    for (const a of floodlights) {
      const dir = new THREE.Vector3(a.x * 0.25, 0, a.z * 0.3).sub(a);
      const len = dir.length() * 0.8;
      const geo = new THREE.ConeGeometry(len * 0.2, len, 20, 1, true).translate(0, -len / 2, 0);
      const cone = new THREE.Mesh(geo, coneMat);
      cone.position.copy(a);
      cone.quaternion.setFromUnitVectors(down, dir.normalize());
      this.group.add(cone);
    }

    // Ball height indicator
    this.heightLine = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 1, 6, 1, true).translate(0, 0.5, 0),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.3, 0.5), transparent: true, opacity: 0.45, depthWrite: false }),
    );
    this.shock = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1, 64).rotateX(-Math.PI / 2),
      additive({
        uniforms: { uColor: { value: new THREE.Color() }, uA: { value: 0 } },
        vertexShader: VERT,
        fragmentShader: `uniform vec3 uColor; uniform float uA; void main(){ gl_FragColor = vec4(uColor*4.0, uA); }`,
      }),
    );
    this.shock.visible = false;
    this.shockAge = 1;
    this.group.add(this.heightLine, this.shock);
  }

  goal(end) {
    this.shockAge = 0;
    this.shock.position.set(0, 0.3, end * (this.arena.length / 2 - 1));
    this.shock.material.uniforms.uColor.value.set(end > 0 ? '#ff6a1f' : '#1f8cff');
  }

  update(dt, ball, cars) {
    const u = this.wallMat.uniforms;
    u.uTime.value += dt;
    const list = [ball, ...cars];
    for (let i = 0; i < u.uP.value.length; i++) {
      if (list[i]) u.uP.value[i].copy(list[i].position);
      else u.uP.value[i].set(0, -99, 0);
    }

    this.heightLine.position.set(ball.position.x, 0.05, ball.position.z);
    this.heightLine.scale.y = Math.max(0.01, ball.position.y - 2);
    this.heightLine.visible = ball.position.y > 3;

    this.shockAge += dt;
    this.shock.visible = this.shockAge < 1;
    this.shock.scale.setScalar(1 + this.shockAge * 34);
    this.shock.material.uniforms.uA.value = Math.max(0, 1 - this.shockAge);
  }

  dispose() {
    const geometries = new Set();
    const materials = new Set();
    this.group.traverse((o) => {
      if (o.geometry) geometries.add(o.geometry);
      if (o.material) materials.add(o.material);
    });
    for (const geo of geometries) geo.dispose();
    for (const mat of materials) mat.dispose();
    this.group.removeFromParent();
    this.group.clear();
  }
}
