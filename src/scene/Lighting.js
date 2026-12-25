import * as THREE from 'three';

/**
 * High-contrast golden-hour daytime Metro Dome lighting rig with a rich procedural
 * stadium-dome PMREM environment map (sky zenith, blazing sun disc + halo, horizontal
 * floodlight ribbon rings, blue/orange end glows, and warm turf bounce) so clearcoat car
 * paint, alloy rims, glass canopy, and armored ball panels catch authentic moving reflections.
 */
export class Lighting {
  constructor(anchors = [], config, { renderer = null, scene = null, shadowMapSize = null } = {}) {
    const l = config.lighting;
    this.group = new THREE.Group();
    this.group.name = 'scene-lighting';
    this._envTarget = null;
    this._scene = scene;

    this.hemisphereLight = new THREE.HemisphereLight(
      l.hemisphereSky,
      l.hemisphereGround,
      l.hemisphereIntensity,
    );
    this.group.add(this.hemisphereLight);

    this.sunLight = new THREE.DirectionalLight(l.sunColor, l.sunIntensity);
    this.sunLight.position.set(l.sunPosition.x, l.sunPosition.y, l.sunPosition.z);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.setScalar(shadowMapSize ?? l.shadowMapSize);
    // Tighter ±58m frustum delivers ~1.6x sharper shadows across cars, ball, and goals.
    const reach = 58;
    Object.assign(this.sunLight.shadow.camera, {
      left: -reach,
      right: reach,
      top: reach,
      bottom: -reach,
      near: 12,
      far: 220,
    });
    this.sunLight.shadow.bias = -0.0003;
    this.sunLight.shadow.normalBias = 0.045;
    this.group.add(this.sunLight);

    // Opposite-side cool skyscraper/sky bounce light for rich warm-vs-cool shading contrast
    this.rimLight = new THREE.DirectionalLight(l.rimColor, l.rimIntensity);
    this.rimLight.position.set(l.rimPosition.x, l.rimPosition.y, l.rimPosition.z);
    this.group.add(this.rimLight);

    for (const anchor of anchors) {
      const spot = new THREE.SpotLight('#fff0d2', l.floodIntensity, 0, 0.85, 0.85, 0);
      spot.position.copy(anchor);
      spot.target.position.set(anchor.x * 0.25, 0, anchor.z * 0.3);
      this.group.add(spot, spot.target);
    }

    // Build high-dynamic-range stadium reflection environment map
    if (renderer && scene) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envScene = new THREE.Scene();
      const tmp = [];
      const track = (obj) => {
        envScene.add(obj);
        tmp.push(obj);
        return obj;
      };

      // High-contrast moody stadium dome shell: dark upper ceiling rafters vs warm horizon slit
      // so weathered steel car panels & roof arches catch crisp rolling light streaks!
      const skyShell = track(new THREE.Mesh(
        new THREE.SphereGeometry(28, 24, 16),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          uniforms: {
            uTop: { value: new THREE.Color('#131820') },
            uMid: { value: new THREE.Color('#6f5b44') },
            uBot: { value: new THREE.Color('#10140f') },
          },
          vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
          fragmentShader: `uniform vec3 uTop,uMid,uBot; varying vec3 vD; void main(){
            float y = vD.y;
            float band = exp(-abs(y - 0.08) * 5.2);
            vec3 col = y >= 0.0 ? mix(uTop, uMid, band) : mix(uBot, uMid * 0.55, clamp(1.0 + y * 3.0, 0.0, 1.0));
            gl_FragColor = vec4(col, 1.0);
          }`,
        }),
      ));
      void skyShell;

      // Blazing high-dynamic-range sun disc + warm halo
      const sunDir = new THREE.Vector3(l.sunPosition.x, l.sunPosition.y, l.sunPosition.z).normalize();
      const sunHalo = track(new THREE.Mesh(
        new THREE.SphereGeometry(6.0, 12, 12),
        new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd392').multiplyScalar(2.4) }),
      ));
      sunHalo.position.copy(sunDir).multiplyScalar(22);

      const sunCore = track(new THREE.Mesh(
        new THREE.SphereGeometry(2.5, 12, 12),
        new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff9ee').multiplyScalar(7.5) }),
      ));
      sunCore.position.copy(sunDir).multiplyScalar(21);

      // Sharp overhead stadium light panels against dark ceiling (crisp metallic specular streaks!)
      const barGeo = new THREE.BoxGeometry(1.1, 0.4, 24);
      const barMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff4df').multiplyScalar(5.8) });
      for (const bx of [-10.5, 10.5]) {
        const bar = track(new THREE.Mesh(barGeo, barMat));
        bar.position.set(bx, 11.2, 0);
      }

      // Subtle cool rim strip + dim team bounce cards for crisp warm/cool edge separation
      const bounceGeo = new THREE.PlaneGeometry(24, 5.5);
      const blueCard = track(new THREE.Mesh(bounceGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color('#1b78d6').multiplyScalar(1.45), side: THREE.DoubleSide })));
      blueCard.position.set(0, 2.2, 20);
      const orangeCard = track(new THREE.Mesh(bounceGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color('#d96818').multiplyScalar(1.35), side: THREE.DoubleSide })));
      orangeCard.position.set(0, 2.2, -20);

      // Razor-bright stadium catwalk ring ribbon
      const ring = track(new THREE.Mesh(
        new THREE.TorusGeometry(20, 0.24, 6, 48),
        new THREE.MeshBasicMaterial({ color: new THREE.Color('#d8e9ff').multiplyScalar(2.8) }),
      ));
      ring.rotation.x = Math.PI * 0.5;
      ring.position.y = 3.2;

      this._envTarget = pmrem.fromScene(envScene, 0.025);
      scene.environment = this._envTarget.texture;

      const disposed = new Set();
      for (const obj of tmp) {
        if (obj.geometry && !disposed.has(obj.geometry)) { disposed.add(obj.geometry); obj.geometry.dispose(); }
        if (obj.material && !disposed.has(obj.material)) { disposed.add(obj.material); obj.material.dispose(); }
      }
      pmrem.dispose();
    }
  }

  update(_dt) {
    // Reserved for dynamic lighting flashes.
  }

  dispose() {
    if (this._envTarget) {
      if (this._scene && this._scene.environment === this._envTarget.texture) {
        this._scene.environment = null;
      }
      this._envTarget.dispose();
      this._envTarget = null;
    }
    this.group.traverse((o) => {
      if (o.isLight) o.dispose();
    });
    this.group.removeFromParent();
    this.group.clear();
  }
}
