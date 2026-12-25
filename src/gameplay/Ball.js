import * as THREE from 'three';
import { createBallTexture } from '../scene/ArenaTextures.js';
import { disposeObject } from '../utils/disposeObject.js';

/**
 * Dynamic arcade football entity pairing a Rapier CCD sphere collider with a metallic hex-panel mesh.
 */
export class Ball {
  constructor(physics, config, { anisotropy = 8 } = {}) {
    this.physics = physics;
    this.config = config;
    this.radius = config.radius;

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

    const map = createBallTexture(anisotropy);
    const geometry = new THREE.SphereGeometry(config.radius, 32, 24);
    const material = new THREE.MeshStandardMaterial({
      map,
      roughness: 0.34,
      metalness: 0.48,
    });

    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = 'turboball-ball';
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;

    // Subtle accent ring halo to track ball easily from across the dome
    const ringGeo = new THREE.TorusGeometry(config.radius * 0.99, 0.06, 8, 32);
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#ffb238',
      emissive: '#ff9d1c',
      emissiveIntensity: 0.75,
      roughness: 0.3,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    this.mesh.add(ring);

    this._prevPos = new THREE.Vector3();
    this._currPos = new THREE.Vector3();
    this._prevQuat = new THREE.Quaternion();
    this._currQuat = new THREE.Quaternion();
    this.syncVisual(1);
  }

  capturePrevState() {
    this.prevState = this.currState;
  }

  captureCurrState() {
    this.currState = this.physics.getBodyState(this.rigidBody);
  }

  reset(position = this.config.spawnPosition) {
    this.physics.resetBody(this.rigidBody, {
      position,
      linearVelocity: { x: 0, y: 0, z: 0 },
      angularVelocity: { x: 0, y: 0, z: 0 },
    });
    this.prevState = this.physics.getBodyState(this.rigidBody);
    this.currState = this.prevState;
    this.syncVisual(1);
  }

  applyTestKick(impulse = { x: 0, y: 6, z: -26 }) {
    const mass = this.rigidBody.mass();
    this.rigidBody.applyImpulse(
      { x: impulse.x * mass, y: impulse.y * mass, z: impulse.z * mass },
      true,
    );
  }

  syncVisual(alpha) {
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
  }

  dispose() {
    disposeObject(this.mesh);
    this.mesh.removeFromParent();
  }
}
