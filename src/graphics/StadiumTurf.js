import * as THREE from 'three';
import { canvasTex, hash2, heightToNormalCanvas, periodicFBM } from './TextureFactory.js';

/**
 * Gritty, played-in stadium turf & 55K instanced 3D grass blades:
 * - Deep muted emerald & dark forest mowing stripes (zero neon toy green)
 * - Soil/mulch noise, muddy scuff patches around goalmouths, kickoff & boost lanes, plus tire ruts
 * - Eroded weathered chalk field lines stippled into the rough turf
 * - Strong baked root AO (dark soil brown base 35% -> muted tip)
 * - 12% drier olive/straw blade variation via per-instance hash
 * - Floodlight anisotropic/rim sheen catching stadium key light as camera rotates
 */
export class StadiumTurf {
  constructor(arena, floor, sunPosition = { x: 65, y: 80, z: -46 }) {
    const W = arena.width;
    const L = arena.length;

    const mapW = 1024;
    const mapH = 1536;
    const heightCanvas = Object.assign(document.createElement('canvas'), { width: 512, height: 768 });
    const roughCanvas = Object.assign(document.createElement('canvas'), { width: 512, height: 768 });
    const hCtx = heightCanvas.getContext('2d');
    const rCtx = roughCanvas.getContext('2d');
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, 512, 768);
    rCtx.fillStyle = 'rgb(228,228,228)';
    rCtx.fillRect(0, 0, 512, 768);

    this.map = canvasTex(mapW, mapH, (g, w, h) => {
      // 1. Muted deep stadium mowing stripes
      for (let i = 0; i < 16; i++) {
        g.fillStyle = i % 2 ? '#254a26' : '#1b3b1e';
        g.fillRect(0, (i * h) / 16, w, h / 16 + 1);
      }

      // 2. Organic FBM soil/mulch mottling layered onto stripes
      const lw = 256;
      const lh = 384;
      const noiseCanvas = Object.assign(document.createElement('canvas'), { width: lw, height: lh });
      const nCtx = noiseCanvas.getContext('2d');
      const img = nCtx.createImageData(lw, lh);
      for (let y = 0; y < lh; y++) {
        const v = y / lh;
        for (let x = 0; x < lw; x++) {
          const u = x / lw;
          const m = periodicFBM(u, v, 8, 4);
          const idx = (y * lw + x) * 4;
          img.data[idx] = Math.round(78 + m * 55);
          img.data[idx + 1] = Math.round(74 + m * 46);
          img.data[idx + 2] = Math.round(48 + m * 30);
          img.data[idx + 3] = Math.round(Math.max(0, m - 0.38) * 140);
        }
      }
      nCtx.putImageData(img, 0, 0);
      g.drawImage(noiseCanvas, 0, 0, w, h);

      // High-frequency soil speckles & blade grain into albedo + height + roughness
      for (let i = 0; i < 55000; i++) {
        const fx = hash2(i, 1.3);
        const fy = hash2(i, 7.7);
        const px = fx * w;
        const py = fy * h;
        const sel = hash2(i, 4.1);
        g.fillStyle = sel > 0.86
          ? 'rgba(116,108,58,0.28)' // dry straw speck
          : sel > 0.42
            ? 'rgba(12,24,10,0.28)' // shadow tuft pocket
            : 'rgba(56,74,40,0.22)'; // muted olive blade
        g.fillRect(px, py, 2.5, 4);

        if (i < 22000) {
          hCtx.fillStyle = sel > 0.5 ? 'rgba(218,218,218,0.4)' : 'rgba(42,42,42,0.42)';
          hCtx.fillRect(fx * 512, fy * 768, 2, 3);
          rCtx.fillStyle = sel > 0.65 ? 'rgba(202,202,202,0.28)' : 'rgba(246,246,246,0.28)';
          rCtx.fillRect(fx * 512, fy * 768, 2, 3);
        }
      }

      // 3. Played-in mud/scuff wear in goalmouths, kickoff circle & boost lanes
      const scuff = (cx, cy, rx, ry, alpha = 0.52) => {
        const grad = g.createRadialGradient(cx, cy, rx * 0.08, cx, cy, rx);
        grad.addColorStop(0, `rgba(54,44,28,${alpha})`);
        grad.addColorStop(0.55, `rgba(48,40,26,${alpha * 0.55})`);
        grad.addColorStop(1, 'rgba(48,40,26,0)');
        g.save();
        g.translate(cx, cy);
        g.scale(1, ry / rx);
        g.fillStyle = grad;
        g.beginPath();
        g.arc(0, 0, rx, 0, Math.PI * 2);
        g.fill();
        g.restore();

        const rg = rCtx.createRadialGradient(cx * 0.5, cy * 0.5, rx * 0.05, cx * 0.5, cy * 0.5, rx * 0.5);
        rg.addColorStop(0, `rgba(245,245,245,${alpha})`);
        rg.addColorStop(1, 'rgba(245,245,245,0)');
        rCtx.fillStyle = rg;
        rCtx.beginPath();
        rCtx.arc(cx * 0.5, cy * 0.5, rx * 0.5, 0, Math.PI * 2);
        rCtx.fill();
      };
      scuff(w * 0.5, 92, 185, 115, 0.62);
      scuff(w * 0.5, h - 92, 185, 115, 0.62);
      scuff(w * 0.5, h * 0.5, 145, 145, 0.44);
      // Tire-rut arcs through midfield corners
      for (const sx of [0.16, 0.84]) {
        for (const sy of [0.14, 0.5, 0.86]) {
          scuff(w * sx, h * sy, 72, 72, 0.36);
        }
      }
      g.strokeStyle = 'rgba(44,36,24,0.22)';
      g.lineWidth = 14;
      for (const offset of [-90, 90]) {
        g.beginPath();
        g.moveTo(w * 0.5 + offset, 120);
        g.bezierCurveTo(w * 0.5 + offset * 2.1, h * 0.35, w * 0.5 - offset * 1.4, h * 0.65, w * 0.5 + offset, h - 120);
        g.stroke();
      }

      // 4. Eroded weathered chalk field lines (stippled grass breaks — never crisp plastic tape!)
      const drawChalkLine = (drawPath) => {
        for (let pass = 0; pass < 3; pass++) {
          g.save();
          g.strokeStyle = pass === 0 ? 'rgba(202,206,192,0.52)' : 'rgba(186,192,174,0.34)';
          g.lineWidth = pass === 0 ? 8 : 11;
          g.setLineDash([7 + pass * 5, 3 + pass * 2]);
          g.lineDashOffset = pass * 4.5;
          drawPath();
          g.stroke();
          g.restore();
        }
      };
      drawChalkLine(() => { g.beginPath(); g.rect(94, 90, w - 188, h - 180); });
      drawChalkLine(() => { g.beginPath(); g.moveTo(94, h * 0.5); g.lineTo(w - 94, h * 0.5); });
      drawChalkLine(() => { g.beginPath(); g.arc(w * 0.5, h * 0.5, 146, 0, Math.PI * 2); });
      drawChalkLine(() => { g.beginPath(); g.rect(w * 0.5 - 208, 90, 416, 188); });
      drawChalkLine(() => { g.beginPath(); g.rect(w * 0.5 - 208, h - 278, 416, 188); });
      // Grass blade erosion punches over chalk lines
      for (let i = 0; i < 6000; i++) {
        const px = hash2(i, 21.3) * w;
        const py = hash2(i, 37.9) * h;
        if (Math.abs(py - h * 0.5) < 160 || py < 290 || py > h - 290 || px < 115 || px > w - 115) {
          g.fillStyle = hash2(i, 9.2) > 0.5 ? 'rgba(30,62,30,0.45)' : 'rgba(42,36,24,0.4)';
          g.fillRect(px, py, 3, 4);
        }
      }
    }, true);

    this.roughnessMap = new THREE.CanvasTexture(roughCanvas);
    this.roughnessMap.colorSpace = THREE.NoColorSpace;
    this.roughnessMap.anisotropy = 8;

    const normalCanvas = heightToNormalCanvas(heightCanvas, 2.5);
    this.normalMap = new THREE.CanvasTexture(normalCanvas);
    this.normalMap.colorSpace = THREE.NoColorSpace;
    this.normalMap.anisotropy = 8;

    const pos = floor.geometry.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) uv.set([pos.getX(i) / W + 0.5, 0.5 - pos.getZ(i) / L], i * 2);
    floor.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    floor.material = new THREE.MeshStandardMaterial({
      map: this.map,
      roughnessMap: this.roughnessMap,
      normalMap: this.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 1.0,
      metalness: 0.02,
      envMapIntensity: 0.48,
    });

    // One tuft of three curved grass blades with smooth bend heights
    const verts = [];
    for (let b = 0; b < 3; b++) {
      const a = b * 2.1;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const v = (x, y, z) => [c * x + s * (z + 0.06), y, -s * x + c * (z + 0.06)];
      const l = v(-0.046, 0, 0);
      const r = v(0.046, 0, 0);
      const ml = v(-0.029, 0.17, 0.03);
      const mr = v(0.029, 0.17, 0.03);
      const t = v(0, 0.3, 0.1);
      verts.push(...l, ...r, ...mr, ...l, ...mr, ...ml, ...ml, ...mr, ...t);
    }

    const geo = new THREE.InstancedBufferGeometry().setAttribute(
      'position',
      new THREE.Float32BufferAttribute(verts, 3),
    );
    this.max = 55000;
    const off = new Float32Array(this.max * 4);
    for (let i = 0; i < this.max; i++) {
      off.set([
        (hash2(i, 2.7) - 0.5) * (W - 11),
        (hash2(i, 8.3) - 0.5) * (L - 11),
        hash2(i, 14.1) * 6.28318,
        0.5 + hash2(i, 23.9) * 0.38,
      ], i * 4);
    }
    geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));

    const sunDir = new THREE.Vector3(sunPosition.x, sunPosition.y, sunPosition.z).normalize();
    this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 },
      uMap: { value: this.map },
      uSize: { value: new THREE.Vector2(W, L) },
      uLightDir: { value: sunDir },
      uPush: { value: [0, 1, 2].map(() => new THREE.Vector3(0, 99, 0)) },
    }]);

    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      fog: true,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 aOff;
        uniform float uTime;
        uniform vec2 uSize;
        uniform vec3 uPush[3];
        varying vec2 vUv;
        varying float vH;
        varying float vRand;
        varying vec3 vWorldPos;
        #include <fog_pars_vertex>
        void main() {
          float c = cos(aOff.z);
          float s = sin(aOff.z);
          vH = position.y / 0.3;
          vRand = fract(sin(dot(aOff.xy, vec2(12.9898, 78.233))) * 43758.5453);
          vec3 p = vec3(c * position.x + s * position.z, position.y, -s * position.x + c * position.z) * aOff.w;
          vec3 w = p + vec3(aOff.x, 0.0, aOff.y);
          p.y *= 1.0 - smoothstep(35.0, 92.0, distance(cameraPosition, w));
          w.y = p.y;
          w.x += (sin(uTime * 1.8 + aOff.x * 0.3 + aOff.y * 0.2) * 0.065 + sin(uTime * 4.1 + aOff.y * 0.9) * 0.025) * vH;
          for (int i = 0; i < 3; i++) {
            vec2 d = aOff.xy - uPush[i].xz;
            float k = (1.0 - smoothstep(1.2, 3.0, length(d))) * step(uPush[i].y, 3.5);
            w.xz += normalize(d + 0.001) * k * vH * 0.36;
            w.y *= 1.0 - 0.8 * k;
          }
          vWorldPos = w;
          vUv = vec2(aOff.x / uSize.x + 0.5, 0.5 - aOff.y / uSize.y);
          vec4 mvPosition = viewMatrix * vec4(w, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uLightDir;
        varying vec2 vUv;
        varying float vH;
        varying float vRand;
        varying vec3 vWorldPos;
        #include <fog_pars_fragment>
        void main() {
          vec3 base = texture2D(uMap, vUv).rgb;
          // 12% drier olive / straw blades for realistic organic field variance
          float dryMix = smoothstep(0.84, 0.97, vRand) * 0.55;
          vec3 bladeCol = mix(base, vec3(0.28, 0.26, 0.11), dryMix);
          bladeCol *= 0.78 + vRand * 0.38;

          // Heavy baked root-level soil ambient occlusion in bottom 35% of every blade!
          vec3 soil = vec3(0.032, 0.024, 0.014);
          vec3 shaded = mix(soil, bladeCol * mix(0.52, 1.28, vH), smoothstep(0.0, 0.42, vH));

          // Crisp anisotropic / floodlight rim sheen catching stadium key light as camera rotates
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 bladeN = normalize(vec3(viewDir.x * 0.25, 0.82, viewDir.z * 0.25));
          float rim = pow(clamp(1.0 - max(0.0, dot(bladeN, viewDir)), 0.0, 1.0), 2.6);
          float backLit = pow(max(0.0, dot(-viewDir, normalize(uLightDir))), 3.0);
          vec3 sheen = vec3(0.46, 0.49, 0.32) * (rim * 0.28 + backLit * 0.42) * smoothstep(0.32, 1.0, vH);

          gl_FragColor = vec4(shaded + sheen, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }
      `,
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
    this.roughnessMap.dispose();
    this.normalMap.dispose();
    this.group.removeFromParent();
    this.group.clear();
  }
}
