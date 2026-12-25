import * as THREE from 'three';
import { canvasTex, speckle } from './TextureFactory.js';

/** Replaces the floor material and grass; blades sample the same texture as the floor. */
export class StadiumTurf {
  constructor(arena, floor) {
    const W = arena.width, L = arena.length;
    this.map = canvasTex(1312, 2048, (g, w, h) => {
      for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#2f7d32' : '#1f5f28'; g.fillRect(0, (i * h) / 16, w, h / 16 + 1); }
      speckle(g, w, h, 90000, 0.09, 3);
      for (const y of [90, h - 90]) {
        const d = g.createRadialGradient(w / 2, y, 10, w / 2, y, 230);
        d.addColorStop(0, 'rgba(110,85,45,.4)'); d.addColorStop(1, 'rgba(110,85,45,0)');
        g.fillStyle = d; g.fillRect(0, 0, w, h);
      }
      g.strokeStyle = 'rgba(215,232,210,.8)'; g.lineWidth = 9;
      g.strokeRect(120, 120, w - 240, h - 240);
      g.beginPath(); g.moveTo(120, h / 2); g.lineTo(w - 120, h / 2); g.stroke();
      g.beginPath(); g.arc(w / 2, h / 2, 190, 0, 7); g.stroke();
      g.strokeRect(w / 2 - 270, 120, 540, 250); g.strokeRect(w / 2 - 270, h - 370, 540, 250);
    }, true);

    const pos = floor.geometry.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) uv.set([pos.getX(i) / W + 0.5, 0.5 - pos.getZ(i) / L], i * 2);
    floor.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    floor.material = new THREE.MeshStandardMaterial({ map: this.map, roughness: 0.92 });

    // One tuft of three curved blades
    const verts = [];
    for (let b = 0; b < 3; b++) {
      const a = b * 2.1, c = Math.cos(a), s = Math.sin(a);
      const v = (x, y, z) => [c * x + s * (z + 0.06), y, -s * x + c * (z + 0.06)];
      const l = v(-0.045, 0, 0), r = v(0.045, 0, 0), ml = v(-0.028, 0.17, 0.03), mr = v(0.028, 0.17, 0.03), t = v(0, 0.3, 0.1);
      verts.push(...l, ...r, ...mr, ...l, ...mr, ...ml, ...ml, ...mr, ...t);
    }
    const geo = new THREE.InstancedBufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    this.max = 55000;
    const off = new Float32Array(this.max * 4);
    for (let i = 0; i < this.max; i++) {
      off.set([(Math.random() - 0.5) * (W - 11), (Math.random() - 0.5) * (L - 11), Math.random() * 6.283, 0.5 + Math.random() * 0.35], i * 4);
    }
    geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));
    this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 }, uMap: { value: null }, uSize: { value: new THREE.Vector2(W, L) },
      uPush: { value: [0, 1, 2].map(() => new THREE.Vector3(0, 99, 0)) },
    }]);
    this.uniforms.uMap.value = this.map;
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, fog: true, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aOff; uniform float uTime; uniform vec2 uSize; uniform vec3 uPush[3];
        varying vec2 vUv; varying float vH;
        #include <fog_pars_vertex>
        void main(){
          float c=cos(aOff.z), s=sin(aOff.z); vH=position.y/0.3;
          vec3 p=vec3(c*position.x+s*position.z, position.y, -s*position.x+c*position.z)*aOff.w;
          vec3 w=p+vec3(aOff.x,0.0,aOff.y);
          p.y*=1.0-smoothstep(35.0,90.0,distance(cameraPosition,w));
          w.y=p.y;
          w.x+=(sin(uTime*1.8+aOff.x*0.3+aOff.y*0.2)*0.06+sin(uTime*4.1+aOff.y*0.9)*0.025)*vH;
          for(int i=0;i<3;i++){ vec2 d=aOff.xy-uPush[i].xz;
            float k=(1.0-smoothstep(1.2,3.0,length(d)))*step(uPush[i].y,3.5);
            w.xz+=normalize(d+0.001)*k*vH*0.35; w.y*=1.0-0.8*k; }
          vUv=vec2(aOff.x/uSize.x+0.5, 0.5-aOff.y/uSize.y);
          vec4 mvPosition=viewMatrix*vec4(w,1.0); gl_Position=projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D uMap; varying vec2 vUv; varying float vH;
        #include <fog_pars_fragment>
        void main(){ gl_FragColor=vec4(texture2D(uMap,vUv).rgb*mix(0.75,1.55,vH),1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.group = new THREE.Group();
    this.group.name = 'stadium-turf';
    this.group.add(this.mesh);
    this._floor = floor;
    this.setQuality('high');
  }

  setQuality(id) {
    this.mesh.geometry.instanceCount = { low: 15000, medium: 40000 }[id] ?? this.max;
  }

  setPushers(points) {
    points.slice(0, this.uniforms.uPush.value.length).forEach((p, i) => this.uniforms.uPush.value[i].copy(p));
  }

  update(dt) {
    this.uniforms.uTime.value += dt;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.map.dispose();
    this.group.removeFromParent();
    this.group.clear();
  }
}
