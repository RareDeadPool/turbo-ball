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

      // Sky gradient shell
      const skyShell = track(new THREE.Mesh(
        new THREE.SphereGeometry(28, 24, 16),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          uniforms: {
            uTop: { value: new THREE.Color(config.colors.skyZenith) },
            uMid: { value: new THREE.Color(config.colors.skyHorizon) },
            uBot: { value: new THREE.Color('#1d2c20') },
          },
          vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
          fragmentShader: `uniform vec3 uTop,uMid,uBot; varying vec3 vD; void main(){
            float y = vD.y;
            vec3 col = y >= 0.0 ? mix(uMid, uTop, pow(y, 0.55)) : mix(uMid, uBot, clamp(-y * 2.5, 0.0, 1.0));
            gl_FragColor = vec4(col * 1.15, 1.0);
          }`,
        }),
      ));
      void skyShell;

      // Blazing golden sun disc + soft bloom halo
      const sunDir = new THREE.Vector3(l.sunPosition.x, l.sunPosition.y, l.sunPosition.z).normalize();
      const sunHalo = track(new THREE.Mesh(
        new THREE.SphereGeometry(6.5, 12, 12),
        new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffdca4').multiplyScalar(1.8) }),
      ));
      sunHalo.position.copy(sunDir).multiplyScalar(22);

      const sunCore = track(new THREE.Mesh(
        new THREE.SphereGeometry(2.6, 12, 12),
        new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff').multiplyScalar(6.0) }),
      ));
      sunCore.position.copy(sunDir).multiplyScalar(21);

      // Overhead glowing stadium light bars (create crisp rolling specular streaks on clearcoat paint!)
      const barGeo = new THREE.BoxGeometry(1.2, 0.45, 22);
      const barMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff5e0').multiplyScalar(3.5) });
      for (const bx of [-10, 10]) {
        const bar = track(new THREE.Mesh(barGeo, barMat));
        bar.position.set(bx, 11.5, 0);
      }

      // Team-colored Blue (+Z) and Orange (-Z) arena reflection bounce cards
      const bounceGeo = new THREE.PlaneGeometry(24, 6);
      const blueCard = track(new THREE.Mesh(bounceGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color('#1b8cff').multiplyScalar(1.35), side: THREE.DoubleSide })));
      blueCard.position.set(0, 2.5, 20);
      const orangeCard = track(new THREE.Mesh(bounceGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color('#f57a1f').multiplyScalar(1.35), side: THREE.DoubleSide })));
      orangeCard.position.set(0, 2.5, -20);

      // Glowing white horizon ring ribbon for sleek rim highlights on curved wheel arches & rims
      const ring = track(new THREE.Mesh(
        new THREE.TorusGeometry(20, 0.35, 6, 48),
        new THREE.MeshBasicMaterial({ color: new THREE.Color('#e8f2ff').multiplyScalar(2.0) }),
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
