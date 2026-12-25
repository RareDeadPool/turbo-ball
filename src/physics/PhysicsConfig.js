/**
 * Centralized physics constants, Metro Dome arena collider dimensions,
 * Dodge Challenger widebody vehicle/dodge tuning, ball physics, and spawn points.
 *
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
  arena: Object.freeze({
    width: 64,
    length: 100,
    height: 24,
    cornerRadius: 12,
    floorCurveRadius: 5.5,
    ceilingCurveRadius: 6.0,
    goalTaperWidth: 4.5,
    goalWidth: 18,
    goalHeight: 9,
    goalDepth: 9,
    goalBackCurveRadius: 2.2,
    wallFriction: 0.32,
    wallRestitution: 0.64,
    floorFriction: 0.74,
    floorRestitution: 0.56,
    cornerSegments: 10,
    sideSegments: 14,
    curveSegments: 8,
    goalDepthSegments: 6,
  }),
  ball: Object.freeze({
    radius: 2.0,
    density: 0.2,
    friction: 0.4,
    restitution: 0.72,
    linearDamping: 0.035,
    angularDamping: 0.07,
    spawnPosition: Object.freeze({ x: 0, y: 2.05, z: 0 }),
  }),
  vehicle: Object.freeze({
    // Challenger widebody dimensions (8.1in x 3.7in x 2.4in reference ratios scaled to ~4.45m long)
    length: 4.45,
    width: 2.04,
    height: 1.32,
    rideHeight: 0.78,
    colliderHalfExtents: Object.freeze({ x: 1.0, y: 0.5, z: 2.18 }),
    density: 1.45,
    friction: 0.16,
    restitution: 0.22,
    linearDamping: 0.2,
    angularDamping: 3.0,
    // 4-wheel spring-damper suspension (F = kx + cv).
    springStiffness: 72,
    springDamping: 12.0,
    rayLength: 2.2,
    frontProbeOffset: 1.5,
    maxWallAttachAngleDeg: 115,
    wallAdhesionForce: 22,
    // Arcade handling & speed-sensitive steering.
    maxSpeed: 35,
    boostMaxSpeed: 50,
    acceleration: 44,
    brakeAcceleration: 38,
    boostAcceleration: 60,
    coastDrag: 6.4,
    lateralGrip: 14.5,
    handbrakeGrip: 2.9,
    steerRate: 2.95,
    highSpeedSteerFactor: 0.62,
    jumpImpulse: 11.4,
    // Double-Space front-flip / forward dodge tuning.
    dodgeWindow: 1.2,
    forwardDodgeImpulse: 19.5,
    frontFlipTorque: 12.8,
    flipDuration: 0.62,
    airControlStrength: 1.0,
    airTurnRate: 2.5,
    flipRecoveryStrength: 7.5,
    landingRecovery: 0.12,
    flipCooldown: 0.1,
    // Boost & supersonic tuning.
    boostCapacity: 100,
    boostStartAmount: 50,
    boostBurnRate: 28,
    supersonicSpeed: 39,
  }),
  match: Object.freeze({
    durationSeconds: 300, // 5:00 regulation match
    kickoffCountdownSeconds: 3.0,
    goalResetDelay: 2.8,
    goalBlastForce: 34,
    goalBlastRadius: 48,
  }),
  boostPads: Object.freeze({
    largeAmount: 100,
    smallAmount: 12,
    largeCooldown: 10.0,
    smallCooldown: 4.0,
    largeRadius: 1.7,
    largeHeight: 2.2,
    smallRadius: 1.05,
    smallHeight: 1.25,
  }),
  spawns: Object.freeze({
    ball: Object.freeze({ x: 0, y: 2.05, z: 0 }),
    teamA: Object.freeze({
      position: Object.freeze({ x: 0, y: 0.85, z: 34 }),
      yaw: Math.PI, // Facing -Z toward center and Team B goal
    }),
    teamB: Object.freeze({
      position: Object.freeze({ x: 0, y: 0.85, z: -34 }),
      yaw: 0, // Facing +Z toward center and Team A goal
    }),
  }),
});
