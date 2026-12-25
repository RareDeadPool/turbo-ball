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
 * Pure math helpers avoiding any dependency on Three.js inside the physics layer.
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

export function yawToQuaternion(yaw = 0) {
  const half = yaw * 0.5;
  return { x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) };
}

/**
 * Manages the single shared Rapier 3D physics world lifecycle, trimesh arena colliders,
 * non-blocking goal/boost sensors, dynamic vehicles/ball, raycasts, and collision events.
 *
 * Kept strictly independent from Three.js and DOM APIs.
 */
export class PhysicsWorld {
  constructor(config = PHYSICS_CONFIG) {
    this.config = config;
    this.world = null;
    this.eventQueue = null;
    this.stepCount = 0;
    this.sensorMetadata = new Map();
    this.entityMetadata = new Map();
  }

  get isInitialized() {
    return this.world !== null;
  }

  get bodyCount() {
    return this.world ? this.world.bodies.len() : 0;
  }

  get colliderCount() {
    return this.world ? this.world.colliders.len() : 0;
  }

  async init() {
    if (this.world) {
      return;
    }

    await ensureRapierInitialized();

    const { x, y, z } = this.config.gravity;
    this.world = new RAPIER.World({ x, y, z });
    this.world.timestep = this.config.fixedTimeStep;
    this.eventQueue = new RAPIER.EventQueue(true);
    this.stepCount = 0;
    this.sensorMetadata.clear();
    this.entityMetadata.clear();
  }

  /**
   * Registers the watertight Metro Dome trimesh collider directly from ArenaGeometry.
   * Uses the exact same vertices and inward-oriented indices used for rendering.
   */
  createArenaTrimesh(colliderMesh, arenaConfig = this.config.arena) {
    this._assertInitialized();

    const arenaBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const desc = RAPIER.ColliderDesc.trimesh(
      colliderMesh.positions,
      colliderMesh.indices,
      RAPIER.TriMeshFlags.ORIENTED,
    )
      .setFriction(arenaConfig.wallFriction)
      .setRestitution(arenaConfig.wallRestitution);

    const collider = this.world.createCollider(desc, arenaBody);
    this.entityMetadata.set(collider.handle, { type: 'arena' });
    return { arenaBody, collider, triangleCount: colliderMesh.indices.length / 3 };
  }

  createSensorBox({ halfExtents, position, metadata }) {
    this._assertInitialized();

    const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(
      position.x,
      position.y,
      position.z,
    );
    const rigidBody = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.cuboid(halfExtents.x, halfExtents.y, halfExtents.z)
      .setSensor(true)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);

    const collider = this.world.createCollider(colliderDesc, rigidBody);
    if (metadata) {
      this.sensorMetadata.set(collider.handle, metadata);
    }
    return { rigidBody, collider };
  }

  createSensorCylinder({ halfHeight, radius, position, metadata }) {
    this._assertInitialized();

    const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(
      position.x,
      position.y,
      position.z,
    );
    const rigidBody = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.cylinder(halfHeight, radius)
      .setSensor(true)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);

    const collider = this.world.createCollider(colliderDesc, rigidBody);
    if (metadata) {
      this.sensorMetadata.set(collider.handle, metadata);
    }
    return { rigidBody, collider };
  }

  createDynamicSphere({
    radius,
    position,
    linearVelocity = { x: 0, y: 0, z: 0 },
    angularVelocity = { x: 0, y: 0, z: 0 },
    friction = 0.42,
    restitution = 0.68,
    linearDamping = 0.04,
    angularDamping = 0.08,
    density = 0.22,
    enableCcd = true,
    metadata = null,
  }) {
    this._assertInitialized();

    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(position.x, position.y, position.z)
      .setLinvel(linearVelocity.x, linearVelocity.y, linearVelocity.z)
      .setAngvel(angularVelocity)
      .setLinearDamping(linearDamping)
      .setAngularDamping(angularDamping)
      .setCcdEnabled(enableCcd);

    const rigidBody = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.ball(radius)
      .setFriction(friction)
      .setRestitution(restitution)
      .setDensity(density)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);

    const collider = this.world.createCollider(colliderDesc, rigidBody);
    if (metadata) {
      this.entityMetadata.set(collider.handle, metadata);
    }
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
    enableCcd = true,
    metadata = null,
  }) {
    this._assertInitialized();

    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(position.x, position.y, position.z)
      .setRotation(rotation)
      .setLinvel(linearVelocity.x, linearVelocity.y, linearVelocity.z)
      .setAngvel(angularVelocity)
      .setLinearDamping(linearDamping)
      .setAngularDamping(angularDamping)
      .setCcdEnabled(enableCcd);

    const rigidBody = this.world.createRigidBody(bodyDesc);

    const colliderDesc = RAPIER.ColliderDesc.cuboid(halfExtents.x, halfExtents.y, halfExtents.z)
      .setFriction(friction)
      .setRestitution(restitution)
      .setDensity(density)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);

    const collider = this.world.createCollider(colliderDesc, rigidBody);
    if (metadata) {
      this.entityMetadata.set(collider.handle, metadata);
    }
    return { rigidBody, collider };
  }

  /**
   * Raycast ignoring sensor volumes and optionally excluding a specific rigid body.
   */
  castRay(origin, direction, maxToi, excludeRigidBody = null) {
    this._assertInitialized();
    const ray = new RAPIER.Ray(origin, direction);
    const hit = this.world.castRayAndGetNormal(
      ray,
      maxToi,
      false,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      undefined,
      excludeRigidBody ?? undefined,
    );
    if (!hit) {
      return null;
    }
    return {
      timeOfImpact: hit.timeOfImpact,
      normal: { x: hit.normal.x, y: hit.normal.y, z: hit.normal.z },
      colliderHandle: hit.collider.handle,
    };
  }

  resetBody(
    rigidBody,
    {
      position,
      rotation = { x: 0, y: 0, z: 0, w: 1 },
      linearVelocity = { x: 0, y: 0, z: 0 },
      angularVelocity = { x: 0, y: 0, z: 0 },
      gravityScale = 1,
    },
  ) {
    this._assertInitialized();
    rigidBody.setTranslation(position, true);
    rigidBody.setRotation(rotation, true);
    rigidBody.setLinvel(linearVelocity, true);
    rigidBody.setAngvel(angularVelocity, true);
    rigidBody.setGravityScale(gravityScale, true);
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
    this.world.step(this.eventQueue);
    this.stepCount += 1;
  }

  /**
   * Drains non-blocking collision/sensor events generated during the last step().
   * Invokes onSensorEvent for goal/boost sensors and optional onContact for dynamic impacts.
   */
  drainSensorEvents(onSensorEvent, onContact = null) {
    if (!this.eventQueue) return;

    this.eventQueue.drainCollisionEvents((handle1, handle2, started) => {
      const s1 = this.sensorMetadata.get(handle1);
      const s2 = this.sensorMetadata.get(handle2);

      if (s1) {
        onSensorEvent({
          sensor: s1,
          entity: this.entityMetadata.get(handle2) ?? null,
          started,
          sensorHandle: handle1,
          otherHandle: handle2,
        });
      } else if (s2) {
        onSensorEvent({
          sensor: s2,
          entity: this.entityMetadata.get(handle1) ?? null,
          started,
          sensorHandle: handle2,
          otherHandle: handle1,
        });
      } else if (onContact && started) {
        const e1 = this.entityMetadata.get(handle1) ?? null;
        const e2 = this.entityMetadata.get(handle2) ?? null;
        if (e1 || e2) {
          onContact({ entity1: e1, entity2: e2, handle1, handle2 });
        }
      }
    });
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
    if (this.eventQueue) {
      this.eventQueue.free();
      this.eventQueue = null;
    }
    if (this.world) {
      this.world.free();
      this.world = null;
    }
    this.sensorMetadata.clear();
    this.entityMetadata.clear();
    this.stepCount = 0;
  }

  _assertInitialized() {
    if (!this.world) {
      throw new Error('PhysicsWorld has not been initialized. Call await init() first.');
    }
  }
}
