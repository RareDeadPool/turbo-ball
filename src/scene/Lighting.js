import * as THREE from 'three';

/**
 * Stadium lighting rig: daytime hemisphere ambient fill, shadow-casting sun key light,
 * and corner floodlight spotlights anchored to Stadium.floodlightAnchors.
 */
export class Lighting {
  constructor(anchors = [], config) {
    const { lighting: l, field } = config;
    this.group = new THREE.Group();
    this.group.name = 'scene-lighting';

    this.hemisphereLight = new THREE.HemisphereLight('#e8f3ff', '#4b5a45', l.hemisphere);
    this.group.add(this.hemisphereLight);

    this.sunLight = new THREE.DirectionalLight('#fff3df', l.sun);
    this.sunLight.position.set(30, 70, 25);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.setScalar(l.shadowMapSize);
    const reach = field.length * 0.65;
    Object.assign(this.sunLight.shadow.camera, {
      left: -reach,
      right: reach,
      top: reach,
      bottom: -reach,
      far: 180,
    });
    this.sunLight.shadow.normalBias = 0.05;
    this.group.add(this.sunLight);

    for (const anchor of anchors) {
      const spot = new THREE.SpotLight('#fff1d6', l.flood, 0, 0.75, 0.8, 0);
      spot.position.copy(anchor);
      spot.target.position.set(anchor.x * 0.2, 0, anchor.z * 0.3);
      this.group.add(spot, spot.target);
    }
  }

  update(_dt) {
    // Reserved for dynamic lighting updates (e.g. time-of-day shifts, goal dimming).
  }

  dispose() {
    this.group.traverse((o) => {
      if (o.isLight) {
        o.dispose();
      }
    });
    this.group.removeFromParent();
    this.group.clear();
  }
}
