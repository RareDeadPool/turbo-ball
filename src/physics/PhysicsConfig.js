/**
 * Centralized physics constants and verification body parameters.
 * Kept strictly independent of Three.js and browser DOM APIs.
 */
export const PHYSICS_CONFIG = Object.freeze({
  fixedTimeStep: 1 / 60,
  maxSubSteps: 5,
  maxFrameDelta: 0.1,
  gravity: Object.freeze({
    x: 0,
    y: -9.81,
    z: 0,
  }),
  defaults: Object.freeze({
    restitution: 0.35,
    friction: 0.6,
    linearDamping: 0.02,
    angularDamping: 0.05,
  }),
  ground: Object.freeze({
    width: 120,
    depth: 80,
    thickness: 1,
    friction: 0.85,
    restitution: 0.25,
  }),
  testObject: Object.freeze({
    halfExtents: Object.freeze({ x: 0.75, y: 0.75, z: 0.75 }),
    spawnPosition: Object.freeze({ x: 0, y: 8, z: 0 }),
    initialAngularVelocity: Object.freeze({ x: 1.4, y: 0.9, z: -0.7 }),
    initialTiltEuler: Object.freeze({ x: 0.25, y: 0.4, z: 0.18 }),
    restitution: 0.55,
    friction: 0.45,
    density: 1.0,
  }),
});
