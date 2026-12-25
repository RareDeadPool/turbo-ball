import * as THREE from 'three';

/**
 * Velocity-responsive fading ribbon trail (ring buffer, zero per-frame allocations).
 * Used for both dynamic ball speed trails and high-speed vehicle boost/motion trails.
 */
export class RibbonTrail {
  constructor({
    maxPoints = 26,
    baseWidth = 1.6,
    color = '#ffb238',
    maxOpacity = 0.55,
    name = 'ribbon-trail',
  } = {}) {
    this.maxPoints = maxPoints;
    this.baseWidth = baseWidth;
    this.maxOpacity = maxOpacity;

    this._points = Array.from({ length: maxPoints }, () => new THREE.Vector3());
    this._widths = new Float32Array(maxPoints);
    this._count = 0;

    // 2 vertices per trail point (left/right edges) -> 2*(maxPoints-1) triangles
    this._positions = new Float32Array(maxPoints * 2 * 3);
    this._alphas = new Float32Array(maxPoints * 2);
    const indices = [];
    for (let i = 0; i < maxPoints - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this._positions, 3));
    this.geometry.setAttribute('aAlpha', new THREE.BufferAttribute(this._alphas, 1));
    this.geometry.setIndex(indices);

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uOpacity: { value: maxOpacity },
      },
      vertexShader: /* glsl */ `
        attribute float aAlpha;
        varying float vAlpha;
        void main() {
          vAlpha = aAlpha;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vAlpha;
        void main() {
          float a = vAlpha * uOpacity;
          if (a <= 0.005) discard;
          gl_FragColor = vec4(uColor * 2.4, a);
        }
      `,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;

    this._dir = new THREE.Vector3();
    this._toCam = new THREE.Vector3();
    this._side = new THREE.Vector3();
  }

  setColor(colorHex) {
    this.material.uniforms.uColor.value.set(colorHex);
  }

  clear() {
    this._count = 0;
    this._alphas.fill(0);
    this.geometry.attributes.aAlpha.needsUpdate = true;
    this.mesh.visible = false;
  }

  /**
   * Advances trail history. Pass active=false to smoothly shrink/fade the trail away.
   */
  update(headPos, cameraPos, { active = true, widthScale = 1, opacityScale = 1 } = {}) {
    if (active && headPos) {
      // Shift history down by 1 slot (head sits at index 0)
      for (let i = Math.min(this._count, this.maxPoints - 1); i > 0; i--) {
        this._points[i].copy(this._points[i - 1]);
        this._widths[i] = this._widths[i - 1];
      }
      this._points[0].copy(headPos);
      this._widths[0] = this.baseWidth * widthScale;
      if (this._count < this.maxPoints) this._count += 1;
    } else if (this._count > 0) {
      this._count -= 1;
    }

    if (this._count < 2) {
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;
    this.material.uniforms.uOpacity.value = this.maxOpacity * opacityScale;

    for (let i = 0; i < this.maxPoints; i++) {
      const idx = Math.min(i, this._count - 1);
      const pt = this._points[idx];
      const nextPt = this._points[Math.min(idx + 1, this._count - 1)];
      const prevPt = this._points[Math.max(idx - 1, 0)];

      this._dir.subVectors(prevPt, nextPt);
      if (this._dir.lengthSq() < 1e-6) this._dir.set(0, 0, 1);
      else this._dir.normalize();

      this._toCam.subVectors(cameraPos, pt).normalize();
      this._side.crossVectors(this._dir, this._toCam).normalize();

      const t = i / Math.max(1, this._count - 1);
      const alive = i < this._count ? 1 - t : 0;
      const halfW = this._widths[idx] * 0.5 * (1 - t * 0.72);

      const v0 = i * 6;
      this._positions[v0] = pt.x + this._side.x * halfW;
      this._positions[v0 + 1] = pt.y + this._side.y * halfW;
      this._positions[v0 + 2] = pt.z + this._side.z * halfW;

      this._positions[v0 + 3] = pt.x - this._side.x * halfW;
      this._positions[v0 + 4] = pt.y - this._side.y * halfW;
      this._positions[v0 + 5] = pt.z - this._side.z * halfW;

      this._alphas[i * 2] = alive * alive;
      this._alphas[i * 2 + 1] = alive * alive;
    }

    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.aAlpha.needsUpdate = true;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
    this.mesh.removeFromParent();
  }
}
