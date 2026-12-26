import gsap from 'gsap';

/**
 * GSAP-powered Garage showroom cinematics:
 * - Smooth camera position + OrbitControls target transitions (power3.out)
 * - Weighted suspension car-swap drop-in bounce (bounce.out) + overhead spotlight pulse
 * - Safe tween cancellation so rapid preset clicks or user drag interrupts immediately
 */
export class GarageAnimator {
  constructor() {
    this._camTweens = [];
    this._dropTween = null;
    this._lightTween = null;
  }

  stopCamera() {
    for (const t of this._camTweens) t.kill();
    this._camTweens.length = 0;
  }

  animateCamera(camera, orbitControls, targetPos, targetLook, { duration = 0.75, ease = 'power3.out' } = {}) {
    this.stopCamera();
    if (!camera) return;

    const posTween = gsap.to(camera.position, {
      x: targetPos[0],
      y: targetPos[1],
      z: targetPos[2],
      duration,
      ease,
      overwrite: 'auto',
    });
    this._camTweens.push(posTween);

    if (orbitControls?.target) {
      const lookTween = gsap.to(orbitControls.target, {
        x: targetLook[0],
        y: targetLook[1],
        z: targetLook[2],
        duration,
        ease,
        overwrite: 'auto',
        onUpdate: () => orbitControls.update?.(),
      });
      this._camTweens.push(lookTween);
    }
  }

  animateCarDrop(carRoot, baseY, keyLight = null, baseLightIntensity = 98) {
    this._dropTween?.kill();
    this._lightTween?.kill();
    if (!carRoot) return;

    carRoot.position.y = baseY + 0.48;
    carRoot.scale.setScalar(0.95);

    this._dropTween = gsap.timeline();
    this._dropTween.to(carRoot.position, {
      y: baseY,
      duration: 0.62,
      ease: 'bounce.out',
    }, 0);
    this._dropTween.to(carRoot.scale, {
      x: 1, y: 1, z: 1,
      duration: 0.42,
      ease: 'power2.out',
    }, 0);

    if (keyLight) {
      keyLight.intensity = baseLightIntensity * 1.45;
      this._lightTween = gsap.to(keyLight, {
        intensity: baseLightIntensity,
        duration: 0.65,
        ease: 'power2.out',
      });
    }
  }

  dispose() {
    this.stopCamera();
    this._dropTween?.kill();
    this._lightTween?.kill();
  }
}
