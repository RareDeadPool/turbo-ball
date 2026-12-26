import * as THREE from 'three';
import { buildBallModel, loadGLBBallModel, DEFAULT_BALL_GLB_URL } from './BallModel.js';
import { disposeObject } from '../utils/disposeObject.js';

/**
 * Dynamic arcade football pairing a CCD Rapier sphere collider (perfect radius = 2.0m)
 * with the supplied Rocket League `.glb` ball model (graceful fallback to procedural panels).
 */
export class Ball {
  constructor(physics, config, { anisotropy = 8, glbUrl = DEFAULT_BALL_GLB_URL } = {}) {
    this.physics = physics;
    this.config = config;
    this.radius = config.radius;
    this._disposed = false;
    this._isGLB = false;

    const { rigidBody, collider } = physics.createDynamicSphere({
      radius: config.radius,
      position: config.spawnPosition,
      friction: config.friction,
      restitution: config.restitution,
      linearDamping: config.linearDamping,
      angularDamping: config.angularDamping,
      density: config.density,
      enableCcd: true,
      metadata: { type: 'ball', id: 'match-ball' },
    });

    this.rigidBody = rigidBody;
    this.collider = collider;

    this.prevState = physics.getBodyState(rigidBody);
    this.currState = this.prevState;
    this._impactFlash = 0;

    const fallback = buildBallModel(config.radius, anisotropy);
    this.mesh = new THREE.Group();
    this.mesh.name = 'turboball-ball-root';
    this._visual = fallback.group;
    this.mesh.add(this._visual);
    this._seamGlowMat = fallback.seamGlowMat;

    this._prevPos = new THREE.Vector3();
    this._currPos = new THREE.Vector3();
    this._prevQuat = new THREE.Quaternion();
    this._currQuat = new THREE.Quaternion();
    this.syncVisual(1, 0.016);

    this.ready = this._loadGLBVisual(glbUrl, config.radius, anisotropy);
  }

  async _loadGLBVisual(url, radius, anisotropy) {
    if (!url) return false;
    try {
      const glb = await loadGLBBallModel(url, radius, anisotropy);
      if (!glb || this._disposed) {
        if (glb?.group) glb.group.removeFromParent();
        return false;
      }
      if (this._visual) {
        this._visual.removeFromParent();
        if (!this._isGLB) disposeObject(this._visual);
      }
      this._visual = glb.group;
      this.mesh.add(this._visual);
      this._seamGlowMat = glb.seamGlowMat;
      this._isGLB = true;
      return true;
    } catch {
      return false;
    }
  }

  triggerImpactFlash(intensity = 1.0) {
    this._impactFlash = Math.min(1.5, Math.max(this._impactFlash, intensity));
  }

  capturePrevState() {
    this.prevState = this.currState;
  }

  captureCurrState() {
    this.currState = this.physics.getBodyState(this.rigidBody);
  }

  applyNetworkState(arr, snapInstant = false) {
    const next = {
      position: { x: arr[0], y: arr[1], z: arr[2] },
      rotation: { x: arr[3], y: arr[4], z: arr[5], w: arr[6] },
      linearVelocity: { x: arr[7], y: arr[8], z: arr[9] },
      angularVelocity: { x: arr[10] ?? 0, y: arr[11] ?? 0, z: arr[12] ?? 0 },
      speed: Math.hypot(arr[7], arr[8], arr[9]),
    };
    const teleport =
      snapInstant ||
      Math.hypot(
        next.position.x - this.currState.position.x,
        next.position.y - this.currState.position.y,
        next.position.z - this.currState.position.z,
      ) > 18;
    this.prevState = teleport ? next : this.currState;
    this.currState = next;
  }

  reset(position = this.config.spawnPosition) {
    this.physics.resetBody(this.rigidBody, {
      position,
      linearVelocity: { x: 0, y: 0, z: 0 },
      angularVelocity: { x: 0, y: 0, z: 0 },
    });
    this._impactFlash = 0;
    this.prevState = this.physics.getBodyState(this.rigidBody);
    this.currState = this.prevState;
    this.syncVisual(1, 0.016);
  }

  applyTestKick(impulse = { x: 0, y: 7, z: -32 }) {
    const mass = this.rigidBody.mass();
    this.rigidBody.applyImpulse(
      { x: impulse.x * mass, y: impulse.y * mass, z: impulse.z * mass },
      true,
    );
    this.triggerImpactFlash(1.1);
  }

  syncVisual(alpha, dt = 0.016) {
    this._prevPos.set(this.prevState.position.x, this.prevState.position.y, this.prevState.position.z);
    this._currPos.set(this.currState.position.x, this.currState.position.y, this.currState.position.z);
    this.mesh.position.lerpVectors(this._prevPos, this._currPos, alpha);

    this._prevQuat.set(
      this.prevState.rotation.x,
      this.prevState.rotation.y,
      this.prevState.rotation.z,
      this.prevState.rotation.w,
    );
    this._currQuat.set(
      this.currState.rotation.x,
      this.currState.rotation.y,
      this.currState.rotation.z,
      this.currState.rotation.w,
    );
    this.mesh.quaternion.slerpQuaternions(this._prevQuat, this._currQuat, alpha);

    // Subtle energy pulse on high-speed impacts
    if (this._impactFlash > 0) {
      this._impactFlash = Math.max(0, this._impactFlash - dt * 3.8);
    }
    if (this._seamGlowMat) {
      const speedGlow = Math.min(1, this.currState.speed / 35) * 0.5;
      this._seamGlowMat.emissiveIntensity = 1.2 + speedGlow + this._impactFlash * 2.2;
    }
  }

  dispose() {
    this._disposed = true;
    if (this._visual && !this._isGLB) {
      disposeObject(this._visual);
    } else if (this._visual && this._isGLB) {
      this._visual.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) m?.dispose?.();
      });
    }
    this._visual?.removeFromParent();
    this._visual = null;
    this.mesh.removeFromParent();
  }
}
