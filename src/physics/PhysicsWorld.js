import RAPIER from '@dimforge/rapier3d-compat';
import { PHYSICS_CONFIG } from './PhysicsConfig.js';

let rapierInitPromise = null;

function ensureRapierInitialized() {
  if (!rapierInitPromise) {
    rapierInitPromise = RAPIER.init();
  }
  return rapierInitPromise;
}

/**
 * Pure math helper converting XYZ Euler radians to a unit quaternion,
 * avoiding any dependency on Three.js inside the physics layer.
 */
export function eulerToQuaternion({ x = 0, y = 0, z = 0 } = {}) {
  const hx = x * 0.5;
  const hy = y * 0.5;
  const hz = z * 0.5;

  const cx = Math.cos(hx);
  const sx = Math.sin(hx);
  const cy = Math.cos(hy);
  const sy = Math.sin(hy);
  const cz = Math.cos(hz);
  const sz = Math.sin(hz);

  return {
    x: sx * cy * cz + cx * sy * sz,
    y: cx * sy * cz - sx * cy * sz,
    z: cx * cy * sz + sx * sy * cz,
    w: cx * cy * cz - sx * sy * sz,
  };
}

/**
 * Manages the Rapier 3D physics world lifecycle, body creation, stepping, and teardown.
 * Kept strictly independent from rendering and DOM code.
 */
export class PhysicsWorld {
  constructor(config = PHYSICS_CONFIG) {
    this.config = config;
    this.world = null;
    this.stepCount = 0;
  }

  get isInitialized() {
    return this.world !== null;
  }

  get bodyCount() {
    return this.world ? this.world.bodies.len() : 0;
  }

  async init() {
    if (this.world) {
      return;
    }

    await ensureRapierInitialized();

    const { x, y, z } = this.config.gravity;
    this.world = new RAPIER.World({ x, y, z });
    this.world.timestep = this.config.fixedTimeStep;
    this.stepCount = 0;
  }

  createGroundPlane(groundConfig = this.config.ground) {
    this._assertInitialized();

    const halfWidth = groundConfig.width * 0.5;
    const halfDepth = groundConfig.depth * 0.5;
    const halfThickness = groundConfig.thickness * 0.5;

    // Position the slab center at -halfThickness so the top collision plane sits at y = 0.
    const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(0, -halfThickness, 0);
    const rigidBody = this.world.createRigidBody(bodyDesc);

    const colliderDesc = RAPIER.ColliderDesc.cuboid(halfWidth, halfThickness, halfDepth)
      .setFriction(groundConfig.friction)
      .setRestitution(groundConfig.restitution);

    const collider = this.world.createCollider(colliderDesc, rigidBody);
    return { rigidBody, collider };
  }

  createDynamicBox({
    halfExtents,
    position,
    rotation = { x: 0, y: 0, z: 0, w: 1 },
    angularVelocity = { x: 0, y: 0, z: 0 },
    linearVelocity = { x: 0, y: 0, z: 0 },
    friction = this.config.defaults.friction,
    restitution = this.config.defaults.restitution,
    linearDamping = this.config.defaults.linearDamping,
    angularDamping = this.config.defaults.angularDamping,
    density = 1.0,
  }) {
    this._assertInitialized();

    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(position.x, position.y, position.z)
      .setRotation(rotation)
      .setLinvel(linearVelocity.x, linearVelocity.y, linearVelocity.z)
      .setAngvel(angularVelocity)
      .setLinearDamping(linearDamping)
      .setAngularDamping(angularDamping);

    const rigidBody = this.world.createRigidBody(bodyDesc);

    const colliderDesc = RAPIER.ColliderDesc.cuboid(
      halfExtents.x,
      halfExtents.y,
      halfExtents.z,
    )
      .setFriction(friction)
      .setRestitution(restitution)
      .setDensity(density);

    const collider = this.world.createCollider(colliderDesc, rigidBody);
    return { rigidBody, collider };
  }

  resetBody(
    rigidBody,
    {
      position,
      rotation = { x: 0, y: 0, z: 0, w: 1 },
      linearVelocity = { x: 0, y: 0, z: 0 },
      angularVelocity = { x: 0, y: 0, z: 0 },
    },
  ) {
    this._assertInitialized();
    rigidBody.setTranslation(position, true);
    rigidBody.setRotation(rotation, true);
    rigidBody.setLinvel(linearVelocity, true);
    rigidBody.setAngvel(angularVelocity, true);
    rigidBody.wakeUp();
  }

  removeBody(rigidBody) {
    if (!this.world || !rigidBody) {
      return;
    }
    this.world.removeRigidBody(rigidBody);
  }

  step() {
    this._assertInitialized();
    this.world.step();
    this.stepCount += 1;
  }

  getBodyState(rigidBody) {
    const t = rigidBody.translation();
    const r = rigidBody.rotation();
    const v = rigidBody.linvel();
    const w = rigidBody.angvel();

    return {
      position: { x: t.x, y: t.y, z: t.z },
      rotation: { x: r.x, y: r.y, z: r.z, w: r.w },
      linearVelocity: { x: v.x, y: v.y, z: v.z },
      angularVelocity: { x: w.x, y: w.y, z: w.z },
      speed: Math.hypot(v.x, v.y, v.z),
    };
  }

  dispose() {
    if (this.world) {
      this.world.free();
      this.world = null;
    }
    this.stepCount = 0;
  }

  _assertInitialized() {
    if (!this.world) {
      throw new Error('PhysicsWorld has not been initialized. Call await init() first.');
    }
  }
}
