import * as THREE from 'three';
import { yawToQuaternion } from '../physics/PhysicsWorld.js';
import { buildIceCharger } from '../graphics/IceChargerModel.js';
import { tryLoadVehicleGLTF } from './VehicleAssetLoader.js';

/**
 * Vehicle entity integrating either an external GLTF Dodge Challenger GT model
 * (via VehicleAssetLoader) or the reference-matched procedural Challenger widebody model.
 *
 * Physics collision geometry stays decoupled as a simplified Rapier chassis box.
 */
export class Car {
  constructor(
    physics,
    config,
    { id = 'car-blue', name = 'PLAYER', isBot = false, team = 'blue', color = '#126be0', accentColor = '#4eb2ff', spawn, model = null, networkDriven = false },
  ) {
    this.physics = physics;
    this.config = config;
    this.id = id;
    this.name = name;
    this.isBot = isBot;
    this.team = team;
    this.accentColor = accentColor;
    this.networkDriven = Boolean(networkDriven);
    this.boost = config.boostStartAmount;
    this.grounded = false;
    this.justLanded = false;
    this.justJumped = false;
    this.justFlipped = false;
    this.landingSpeed = 0;
    this.lateralSlip = 0;
    this.isHandbraking = false;
    this.steerAngle = 0;
    this.state = 'grounded';
    this.surfaceNormal = { x: 0, y: 1, z: 0 };
    this.isBoosting = false;
    this.wheelStates = [0, 0, 0, 0];
    this.wheelContacts = [null, null, null, null];

    const built = model ?? buildIceCharger({ color, accentColor });
    this.assetSource = built.source ?? 'procedural-challenger';
    this.hasAnimatedWheels = built.hasAnimatedWheels ?? true;
    this.wheelContactOffsets = built.wheelContactOffsets ?? [
      { x: -0.96, y: 0, z: 1.38 },
      { x: 0.96, y: 0, z: 1.38 },
      { x: -0.98, y: 0, z: -1.36 },
      { x: 0.98, y: 0, z: -1.36 },
    ];
    this.exhaustPositions = built.exhaustPositions ?? [
      new THREE.Vector3(-0.56, -0.1, -2.28),
      new THREE.Vector3(0.56, -0.1, -2.28),
    ];

    if (this.networkDriven) {
      const q = yawToQuaternion(spawn.yaw);
      this.rigidBody = null;
      this.collider = null;
      this.prevState = {
        position: { ...spawn.position },
        rotation: q,
        linearVelocity: { x: 0, y: 0, z: 0 },
        angularVelocity: { x: 0, y: 0, z: 0 },
        speed: 0,
      };
      this.currState = this.prevState;
    } else {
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
    }

    this.mesh = built.root;
    this.mesh.name = `turboball-car-${id}`;
    this._rig = built;
    this.paintEngine = built.paintEngine ?? null;
    this._bodyGroup = built.bodyGroup;
    this._wheelAssemblies = built.wheelAssemblies;
    this._flames = built.flames;
    this._boostLight = built.boostLight ?? null;
    this._brakeLightMat = built.brakeLightMat;
    this._reverseLightMat = built.reverseLightMat;
    this._ownedMaterials = built.ownedMaterials ?? [];
    this._wheelSpin = 0;
    this._smoothPitch = 0;
    this._smoothRoll = 0;
    this._fxPhase = Math.random() * Math.PI * 2;

    this._prevPos = new THREE.Vector3();
    this._currPos = new THREE.Vector3();
    this._prevQuat = new THREE.Quaternion();
    this._currQuat = new THREE.Quaternion();
    this._fwdVec = new THREE.Vector3();
    this._rightVec = new THREE.Vector3();
    this._velVec = new THREE.Vector3();

    this.syncVisual(1);
  }

  static async create(physics, config, options) {
    let loaded = null;
    if (options.gltfUrl) {
      loaded = await tryLoadVehicleGLTF(options.gltfUrl, {
        targetLength: options.targetLength ?? config.length,
        paintColor: options.color,
        accentColor: options.accentColor,
      });
    }
    return new Car(physics, config, { ...options, model: loaded });
  }

  setAccentColor(hex) {
    const prev = this.accentColor?.toLowerCase?.();
    this.accentColor = hex;
    if (this._rig?.setAccentColor) {
      this._rig.setAccentColor(hex);
      return;
    }
    for (const mat of this._ownedMaterials) {
      if (!mat || !mat.isMaterial) continue;
      if (mat.emissive && mat.color && prev && mat.color.getHexString() === prev.replace('#', '')) {
        mat.color.set(hex);
        mat.emissive.set(hex);
      }
    }
  }

  setPrimaryColor(hex) {
    this._rig?.setPrimaryColor?.(hex);
  }

  setFinish(finishId) {
    this._rig?.setFinish?.(finishId);
  }

  setRimStyle(styleId) {
    this._rig?.setRimStyle?.(styleId);
  }

  setRimColor(hex) {
    this._rig?.setRimColor?.(hex);
  }

  setCaliperColor(hex) {
    this._rig?.setCaliperColor?.(hex);
  }

  setFlameTheme(theme) {
    this._rig?.setFlameTheme?.(theme);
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
    if (!this.rigidBody) return;
    this.currState = this.physics.getBodyState(this.rigidBody);
  }

  applyNetworkState(snap, snapInstant = false) {
    const next = {
      position: { x: snap.p[0], y: snap.p[1], z: snap.p[2] },
      rotation: { x: snap.q[0], y: snap.q[1], z: snap.q[2], w: snap.q[3] },
      linearVelocity: { x: snap.v[0], y: snap.v[1], z: snap.v[2] },
      angularVelocity: { x: 0, y: 0, z: 0 },
      speed: Math.hypot(snap.v[0], snap.v[1], snap.v[2]),
    };
    const teleport =
      snapInstant ||
      Math.hypot(
        next.position.x - this.currState.position.x,
        next.position.y - this.currState.position.y,
        next.position.z - this.currState.position.z,
      ) > 14;
    this.prevState = teleport ? next : this.currState;
    this.currState = next;
    this.boost = snap.b;
    this.grounded = Boolean(snap.g);
    this.isBoosting = Boolean(snap.bo);
    this.isHandbraking = Boolean(snap.hb);
    this.steerAngle = snap.sa ?? 0;
    this.lateralSlip = snap.ls ?? 0;
    this.state = snap.st ?? 'grounded';
    if (Array.isArray(snap.ws)) this.wheelStates = snap.ws;
  }

  reset(spawn, resetBoost = true) {
    if (!this.rigidBody) return;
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
    this.justJumped = false;
    this.justFlipped = false;
    this.lateralSlip = 0;
    this.isHandbraking = false;
    this.state = 'grounded';
    this.wheelStates = [0, 0, 0, 0];
    this.wheelContacts = [null, null, null, null];
    this.surfaceNormal = { x: 0, y: 1, z: 0 };
    this._smoothPitch = 0;
    this._smoothRoll = 0;
    this.prevState = this.physics.getBodyState(this.rigidBody);
    this.currState = this.prevState;
    this.syncVisual(1);
  }

  syncVisual(alpha, dt = 0.016, controls = {}) {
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

    this._fwdVec.set(0, 0, 1).applyQuaternion(this.mesh.quaternion);
    this._rightVec.set(1, 0, 0).applyQuaternion(this.mesh.quaternion);
    this._velVec.set(
      this.currState.linearVelocity.x,
      this.currState.linearVelocity.y,
      this.currState.linearVelocity.z,
    );
    const fwdSpeed = this._velVec.dot(this._fwdVec);
    const latSpeed = this._velVec.dot(this._rightVec);

    // Wheel spin driven by longitudinal velocity (r = 0.402m).
    this._wheelSpin += (fwdSpeed * dt) / 0.402;
    if (this._rig?.updateWheels) {
      this._rig.updateWheels(this.steerAngle, this._wheelSpin, this.wheelStates);
    } else {
      for (let i = 0; i < this._wheelAssemblies.length; i++) {
        const wa = this._wheelAssemblies[i];
        const comp = Math.max(-0.14, Math.min(0.16, (this.wheelStates[i] ?? 0) * 0.42));
        wa.knuckle.position.y = wa.baseY + comp;
        wa.knuckle.rotation.y = wa.isFront ? -this.steerAngle * 0.44 : 0;
        wa.wheelSpin.rotation.x = this._wheelSpin;
      }
    }

    // Subtle chassis squat / dive / roll on sprung body while grounded.
    const targetPitch = this.grounded
      ? THREE.MathUtils.clamp(throttleInput * -0.042 + (this.isBoosting ? -0.032 : 0), -0.085, 0.06)
      : 0;
    const targetRoll = this.grounded
      ? THREE.MathUtils.clamp(
          latSpeed * 0.008 + this.steerAngle * 0.028 * Math.min(1, Math.abs(fwdSpeed) / 14),
          -0.09,
          0.09,
        )
      : 0;
    const blend = 1 - Math.exp(-10 * dt);
    this._smoothPitch += (targetPitch - this._smoothPitch) * blend;
    this._smoothRoll += (targetRoll - this._smoothRoll) * blend;
    this._bodyGroup.rotation.x = this._smoothPitch;
    this._bodyGroup.rotation.z = this._smoothRoll;

    // Brake & reverse lights driven by actual input + velocity.
    const braking = throttleInput < 0 && fwdSpeed > 0.6;
    const reversing = throttleInput < 0 && fwdSpeed <= 0.6;
    this._brakeLightMat.emissiveIntensity = braking ? 2.8 : 0.95;
    this._reverseLightMat.emissiveIntensity = reversing ? 1.9 : 0.0;

    // Boost exhaust flames & smooth harmonic thruster glow (no random strobe flicker!).
    this._fxPhase += dt * 28;
    for (const flame of this._flames) {
      flame.visible = this.isBoosting;
      if (this.isBoosting) {
        const speedScale = 0.85 + Math.min(0.65, this.currState.speed / 50);
        const shimmer = 0.96 + Math.sin(this._fxPhase) * 0.055 + Math.sin(this._fxPhase * 2.1) * 0.025;
        flame.scale.set(1, 1, speedScale * shimmer);
      }
    }
    if (this._boostLight) {
      this._boostLight.intensity = this.isBoosting
        ? 7.8 + Math.sin(this._fxPhase * 0.9) * 0.45 + Math.sin(this._fxPhase * 1.9) * 0.2
        : 0;
    }
  }

  dispose() {
    if (this.physics && this.collider) {
      this.physics.entityMetadata?.delete(this.collider.handle);
    }
    if (this.physics && this.rigidBody) {
      this.physics.removeBody(this.rigidBody);
      this.rigidBody = null;
      this.collider = null;
    }
    // Always dispose freshly projected DecalGeometry meshes & materials
    if (this._rig?.decalGroup) {
      for (const d of [...this._rig.decalGroup.children]) {
        d.geometry?.dispose?.();
        d.material?.dispose?.();
        this._rig.decalGroup.remove(d);
      }
    }
    // Only dispose non-GLB procedural geometries (GLB clones share prototype geometries!)
    if (!this._rig?.isGLB) {
      const geos = new Set();
      this.mesh?.traverse((o) => {
        if (o.geometry) geos.add(o.geometry);
      });
      for (const g of geos) {
        g.disposeBoundsTree?.();
        g.dispose();
      }
    }
    const uniqueOwned = new Set(this._ownedMaterials);
    for (const mat of uniqueOwned) mat?.dispose?.();
    this._ownedMaterials = [];
    this.paintEngine = null;
    this.mesh.removeFromParent();
  }
}
