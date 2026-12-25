import * as THREE from 'three';

/**
 * Golden-hour daytime Metro Dome lighting rig:
 * - Sky/ground hemisphere ambient fill
 * - Warm shadow-casting directional sunlight
 * - Cool sky/skyscraper bounce rim light (no shadow cost)
 * - Subtle corner floodlight spotlights anchored to Stadium.floodlightAnchors
 * - Optional procedural PMREM environment reflections built directly from arena sky colors
 */
export class Lighting {
  constructor(anchors = [], config, { renderer = null, scene = null } = {}) {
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
    this.sunLight.shadow.mapSize.setScalar(l.shadowMapSize);
    const reach = 74;
    Object.assign(this.sunLight.shadow.camera, {
      left: -reach,
      right: reach,
      top: reach,
      bottom: -reach,
      near: 10,
      far: 240,
    });
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.06;
    this.group.add(this.sunLight);

    // Opposite-side cool bounce light to keep shadow areas crisp and legible
    this.rimLight = new THREE.DirectionalLight(l.rimColor, l.rimIntensity);
    this.rimLight.position.set(l.rimPosition.x, l.rimPosition.y, l.rimPosition.z);
    this.group.add(this.rimLight);

    for (const anchor of anchors) {
      const spot = new THREE.SpotLight('#fff0d2', l.floodIntensity, 0, 0.85, 0.85, 0);
      spot.position.copy(anchor);
      spot.target.position.set(anchor.x * 0.25, 0, anchor.z * 0.3);
      this.group.add(spot, spot.target);
    }

    // Build a lightweight procedural reflection map for glossy glass, steel, cars, and ball
    if (renderer && scene) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(config.colors.skyHorizon);
      const topDome = new THREE.Mesh(
        new THREE.SphereGeometry(20, 16, 12),
        new THREE.MeshBasicMaterial({ color: config.colors.skyZenith, side: THREE.BackSide }),
      );
      topDome.position.y = 4;
      envScene.add(topDome);

      const sunCard = new THREE.Mesh(
        new THREE.SphereGeometry(3, 8, 8),
        new THREE.MeshBasicMaterial({ color: '#ffefd2' }),
      );
      sunCard.position.set(l.sunPosition.x * 0.2, l.sunPosition.y * 0.2, l.sunPosition.z * 0.2);
      envScene.add(sunCard);

      this._envTarget = pmrem.fromScene(envScene, 0.04);
      scene.environment = this._envTarget.texture;
      topDome.geometry.dispose();
      topDome.material.dispose();
      sunCard.geometry.dispose();
      sunCard.material.dispose();
      pmrem.dispose();
    }
  }

  update(_dt) {
    // Reserved for dynamic lighting updates (e.g. goal strobe / time-of-day shifts).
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
      if (o.isLight) {
        o.dispose();
      }
    });
    this.group.removeFromParent();
    this.group.clear();
  }
}
