import * as THREE from 'three';
import { yawToQuaternion } from '../physics/PhysicsWorld.js';
import { buildCarModel } from './CarModel.js';

/**
 * Arcade car-football vehicle pairing the sculpted TurboBall Aero Coupe model
 * with a dynamic Rapier rigid body, live 4-wheel suspension travel, steering, and lights.
 */
export class Car {
  constructor(
    physics,
    config,
    { id = 'car-blue', team = 'blue', color = '#1b8cff', accentColor = '#4eb2ff', spawn },
  ) {
    this.physics = physics;
    this.config = config;
    this.id = id;
    this.team = team;
    this.boost = config.boostStartAmount;
    this.grounded = false;
    this.justLanded = false;
    this.landingSpeed = 0;
    this.lateralSlip = 0;
    this.surfaceNormal = { x: 0, y: 1, z: 0 };
    this.isBoosting = false;
    this.wheelStates = [0, 0, 0, 0]; // Live compression per wheel (FL, FR, RL, RR)

    const { rigidBody, collider } = physics.createDynamicBox({
      halfExtents: config.colliderHalfExtents,
      position: spawn.position,
      rotation: yawToQuaternion(spawn.yaw),
      friction: config.friction,
      restitution: config.restitution,
      linearDamping: config.linearDamping,
      angularDamping: config.angularDamping,
      density: config.density,
      enableCcd: true,
      metadata: { type: 'vehicle', id, team },
    });

    this.rigidBody = rigidBody;
    this.collider = collider;
    this.prevState = physics.getBodyState(rigidBody);
    this.currState = this.prevState;

    const model = buildCarModel({ color, accentColor });
    this.mesh = model.root;
    this.mesh.name = `turboball-car-${id}`;
    this._bodyGroup = model.bodyGroup;
    this._wheelAssemblies = model.wheelAssemblies;
    this._flames = model.flames;
    this._brakeLightMat = model.brakeLightMat;
    this._reverseLightMat = model.reverseLightMat;
    this._ownedMaterials = model.ownedMaterials;
    this._wheelSpin = 0;
    this._smoothPitch = 0;
    this._smoothRoll = 0;

    this._prevPos = new THREE.Vector3();
    this._currPos = new THREE.Vector3();
    this._prevQuat = new THREE.Quaternion();
    this._currQuat = new THREE.Quaternion();
    this._fwdVec = new THREE.Vector3();
    this._rightVec = new THREE.Vector3();
    this._velVec = new THREE.Vector3();

    this.syncVisual(1);
  }

  addBoost(amount) {
    if (this.boost >= this.config.boostCapacity) {
      return false;
    }
    this.boost = Math.min(this.config.boostCapacity, this.boost + amount);
    return true;
  }

  capturePrevState() {
    this.prevState = this.currState;
  }

  captureCurrState() {
    this.currState = this.physics.getBodyState(this.rigidBody);
  }

  reset(spawn, resetBoost = true) {
    this.physics.resetBody(this.rigidBody, {
      position: spawn.position,
      rotation: yawToQuaternion(spawn.yaw),
      linearVelocity: { x: 0, y: 0, z: 0 },
      angularVelocity: { x: 0, y: 0, z: 0 },
      gravityScale: 1,
    });
    if (resetBoost) {
      this.boost = this.config.boostStartAmount;
    }
    this.isBoosting = false;
    this.grounded = false;
    this.justLanded = false;
    this.lateralSlip = 0;
    this.wheelStates = [0, 0, 0, 0];
    this.surfaceNormal = { x: 0, y: 1, z: 0 };
    this._smoothPitch = 0;
    this._smoothRoll = 0;
    this.prevState = this.physics.getBodyState(this.rigidBody);
    this.currState = this.prevState;
    this.syncVisual(1);
  }

  syncVisual(alpha, dt = 0.016, controls = {}) {
    const steerInput = (controls.steerRight ? 1 : 0) - (controls.steerLeft ? 1 : 0);
    const throttleInput = (controls.accelerate ? 1 : 0) - (controls.brake ? 1 : 0);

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

    // Derive forward & lateral velocities directly from actual physics velocity
    this._fwdVec.set(0, 0, 1).applyQuaternion(this.mesh.quaternion);
    this._rightVec.set(1, 0, 0).applyQuaternion(this.mesh.quaternion);
    this._velVec.set(
      this.currState.linearVelocity.x,
      this.currState.linearVelocity.y,
      this.currState.linearVelocity.z,
    );
    const fwdSpeed = this._velVec.dot(this._fwdVec);
    const latSpeed = this._velVec.dot(this._rightVec);

    // Wheel spin tied directly to actual longitudinal speed (r = 0.395m)
    this._wheelSpin += (fwdSpeed * dt) / 0.395;

    for (let i = 0; i < this._wheelAssemblies.length; i++) {
      const wa = this._wheelAssemblies[i];
      // Live suspension compression clamped within physical travel range
      const comp = Math.max(-0.14, Math.min(0.16, (this.wheelStates[i] ?? 0) * 0.42));
      wa.knuckle.position.y = wa.baseY + comp;
      wa.knuckle.rotation.y = wa.isFront ? -steerInput * 0.44 : 0;
      wa.wheelSpin.rotation.x = this._wheelSpin;
    }

    // Subtle physical chassis pitch (acceleration squat / brake dive) & cornering roll
    const targetPitch = this.grounded
      ? THREE.MathUtils.clamp((throttleInput * -0.045) + (this.isBoosting ? -0.035 : 0), -0.09, 0.06)
      : 0;
    const targetRoll = this.grounded
      ? THREE.MathUtils.clamp(latSpeed * 0.008 + steerInput * 0.025 * Math.min(1, Math.abs(fwdSpeed) / 15), -0.09, 0.09)
      : 0;
    const blend = 1 - Math.exp(-10 * dt);
    this._smoothPitch += (targetPitch - this._smoothPitch) * blend;
    this._smoothRoll += (targetRoll - this._smoothRoll) * blend;
    this._bodyGroup.rotation.x = this._smoothPitch;
    this._bodyGroup.rotation.z = this._smoothRoll;

    // Brake & reverse lights driven directly by throttle/velocity
    const braking = throttleInput < 0 && fwdSpeed > 0.5;
    const reversing = throttleInput < 0 && fwdSpeed <= 0.5;
    this._brakeLightMat.emissiveIntensity = braking ? 2.6 : 0.75;
    this._reverseLightMat.emissiveIntensity = reversing ? 1.8 : 0.0;

    // Layered boost afterburner cones
    for (const flame of this._flames) {
      flame.visible = this.isBoosting;
      if (this.isBoosting) {
        const s = 0.85 + Math.random() * 0.48;
        flame.scale.set(1, 1, s);
      }
    }
  }

  dispose() {
    for (const mat of this._ownedMaterials) mat?.dispose();
    this._ownedMaterials = [];
    this.mesh.removeFromParent();
  }
}
