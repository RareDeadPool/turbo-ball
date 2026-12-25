import * as THREE from 'three';
import { yawToQuaternion } from '../physics/PhysicsWorld.js';
import { disposeObject } from '../utils/disposeObject.js';

/**
 * Arcade car-football vehicle entity pairing a sculpted 3D muscle-coupe chassis
 * with a dynamic Rapier rigid body aligned to PhysicsConfig.vehicle dimensions (4 x 2 x 1.4m).
 */
export class Car {
  constructor(physics, config, { id = 'car-blue', team = 'blue', color = '#1b8cff', spawn }) {
    this.physics = physics;
    this.config = config;
    this.id = id;
    this.team = team;
    this.boost = config.boostStartAmount;
    this.grounded = false;
    this.surfaceNormal = { x: 0, y: 1, z: 0 };
    this.isBoosting = false;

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

    const built = this._buildMesh(color);
    this.mesh = built.group;
    this.mesh.name = `turboball-car-${id}`;
    this._wheels = built.wheels;
    this._frontPivots = built.frontPivots;
    this._flames = built.flames;
    this._wheelSpin = 0;

    this._prevPos = new THREE.Vector3();
    this._currPos = new THREE.Vector3();
    this._prevQuat = new THREE.Quaternion();
    this._currQuat = new THREE.Quaternion();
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
    this.surfaceNormal = { x: 0, y: 1, z: 0 };
    this.prevState = this.physics.getBodyState(this.rigidBody);
    this.currState = this.prevState;
    this.syncVisual(1);
  }

  syncVisual(alpha, dt = 0.016, steerInput = 0) {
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

    // Wheel spin & front steering feedback
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(this.mesh.quaternion);
    const vel = new THREE.Vector3(
      this.currState.linearVelocity.x,
      this.currState.linearVelocity.y,
      this.currState.linearVelocity.z,
    );
    const fwdSpeed = vel.dot(forward);
    this._wheelSpin += (fwdSpeed * dt) / 0.36;
    for (const w of this._wheels) {
      w.rotation.x = this._wheelSpin;
    }
    for (const p of this._frontPivots) {
      p.rotation.y = -steerInput * 0.42;
    }

    // Twin boost exhaust flames
    for (const flame of this._flames) {
      flame.visible = this.isBoosting;
      if (this.isBoosting) {
        const s = 0.85 + Math.random() * 0.45;
        flame.scale.set(1, s, 1);
      }
    }
  }

  dispose() {
    disposeObject(this.mesh);
    this.mesh.removeFromParent();
  }

  _buildMesh(colorHex) {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.28,
      metalness: 0.55,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: '#1b2028',
      roughness: 0.5,
      metalness: 0.45,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#1e2c3a',
      roughness: 0.1,
      metalness: 0.85,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: '#dce2e8',
      roughness: 0.25,
      metalness: 0.85,
    });
    const headLightMat = new THREE.MeshStandardMaterial({
      color: '#fff6e0',
      emissive: '#fff0c8',
      emissiveIntensity: 1.4,
    });
    const tailLightMat = new THREE.MeshStandardMaterial({
      color: '#ff3d3d',
      emissive: '#ff2222',
      emissiveIntensity: 1.1,
    });
    const flameMat = new THREE.MeshBasicMaterial({
      color: '#ffb238',
      transparent: true,
      opacity: 0.88,
    });

    // Lower chassis tub (approx 4.0 x 0.6 x 2.0, offset slightly down to ride over wheels)
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.52, 3.92), bodyMat);
    chassis.position.set(0, -0.06, 0);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    group.add(chassis);

    // Sculpted front hood wedge & splitter
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.12, 0.6), darkMat);
    splitter.position.set(0, -0.32, 1.78);
    group.add(splitter);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.26, 1.55), bodyMat);
    hood.position.set(0, 0.2, 1.05);
    hood.rotation.x = 0.08;
    hood.castShadow = true;
    group.add(hood);

    // Cockpit cabin & tinted windshield
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.46, 1.72), glassMat);
    cabin.position.set(0, 0.44, -0.25);
    cabin.castShadow = true;
    group.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.1, 1.1), bodyMat);
    roof.position.set(0, 0.68, -0.32);
    group.add(roof);

    // Rear spoiler wing
    for (const sx of [-0.56, 0.56]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.36, 0.2), darkMat);
      strut.position.set(sx, 0.4, -1.72);
      group.add(strut);
    }
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.1, 0.44), darkMat);
    wing.position.set(0, 0.58, -1.78);
    wing.rotation.x = -0.14;
    wing.castShadow = true;
    group.add(wing);

    // Headlights & taillights
    for (const sx of [-0.66, 0.66]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.08), headLightMat);
      hl.position.set(sx, 0.04, 1.96);
      group.add(hl);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.08), tailLightMat);
      tl.position.set(sx, 0.08, -1.96);
      group.add(tl);
    }

    // Twin exhaust boosters & flame cones
    const flames = [];
    const flameGeo = new THREE.ConeGeometry(0.18, 1.35, 10);
    for (const sx of [-0.42, 0.42]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.35, 10), darkMat);
      pipe.rotation.x = Math.PI * 0.5;
      pipe.position.set(sx, -0.16, -2.02);
      group.add(pipe);

      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.rotation.x = -Math.PI * 0.5;
      flame.position.set(sx, -0.16, -2.85);
      flame.visible = false;
      group.add(flame);
      flames.push(flame);
    }

    // 4 wheels with front steering pivots
    const tireGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.32, 16);
    tireGeo.rotateZ(Math.PI * 0.5);
    const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.34, 10);
    rimGeo.rotateZ(Math.PI * 0.5);

    const wheels = [];
    const frontPivots = [];
    for (const [wx, wz, isFront] of [
      [-0.92, 1.24, true],
      [0.92, 1.24, true],
      [-0.92, -1.24, false],
      [0.92, -1.24, false],
    ]) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, -0.34, wz);
      const wheel = new THREE.Group();
      wheel.add(new THREE.Mesh(tireGeo, darkMat));
      wheel.add(new THREE.Mesh(rimGeo, rimMat));
      pivot.add(wheel);
      group.add(pivot);
      wheels.push(wheel);
      if (isFront) frontPivots.push(pivot);
    }

    return { group, wheels, frontPivots, flames };
  }
}
