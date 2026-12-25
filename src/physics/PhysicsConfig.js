/**
 * Centralized physics constants, Metro Dome arena collider dimensions,
 * vehicle/ball parameters, and kickoff spawn layout.
 *
 * Kept strictly independent of Three.js and browser DOM APIs.
 * Coordinate convention: X = width, Y = vertical (ground = 0), Z = length (goals at +-Z).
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
    wallRestitution: 0.62,
    floorFriction: 0.72,
    floorRestitution: 0.55,
    cornerSegments: 10,
    sideSegments: 14,
    curveSegments: 8,
    goalDepthSegments: 6,
  }),
  ball: Object.freeze({
    radius: 2.0,
    density: 0.22,
    friction: 0.42,
    restitution: 0.68,
    linearDamping: 0.04,
    angularDamping: 0.08,
    spawnPosition: Object.freeze({ x: 0, y: 2.05, z: 0 }),
  }),
  vehicle: Object.freeze({
    length: 4.0,
    width: 2.0,
    height: 1.4,
    rideHeight: 0.78,
    colliderHalfExtents: Object.freeze({ x: 0.96, y: 0.52, z: 1.92 }),
    density: 1.35,
    friction: 0.18,
    restitution: 0.2,
    linearDamping: 0.22,
    angularDamping: 3.5,
    // Suspension spring-damper parameters along surface normal.
    springStiffness: 68,
    springDamping: 11.5,
    rayLength: 2.15,
    frontProbeOffset: 1.35,
    maxWallAttachAngleDeg: 115,
    wallAdhesionForce: 22,
    // Arcade driving parameters.
    maxSpeed: 34,
    boostMaxSpeed: 48,
    acceleration: 44,
    brakeAcceleration: 36,
    boostAcceleration: 58,
    coastDrag: 6.5,
    lateralGrip: 14.0,
    handbrakeGrip: 3.2,
    steerRate: 2.85,
    airTurnRate: 2.2,
    alignGain: 14.0,
    jumpImpulse: 11.0,
    boostCapacity: 100,
    boostStartAmount: 45,
    boostBurnRate: 30,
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
    kickoffAlternates: Object.freeze([
      Object.freeze({
        teamA: Object.freeze({ position: Object.freeze({ x: 14, y: 0.85, z: 26 }), yaw: Math.PI + 0.45 }),
        teamB: Object.freeze({ position: Object.freeze({ x: -14, y: 0.85, z: -26 }), yaw: 0.45 }),
      }),
      Object.freeze({
        teamA: Object.freeze({ position: Object.freeze({ x: -14, y: 0.85, z: 26 }), yaw: Math.PI - 0.45 }),
        teamB: Object.freeze({ position: Object.freeze({ x: 14, y: 0.85, z: -26 }), yaw: -0.45 }),
      }),
      Object.freeze({
        teamA: Object.freeze({ position: Object.freeze({ x: 0, y: 0.85, z: 34 }), yaw: Math.PI }),
        teamB: Object.freeze({ position: Object.freeze({ x: 0, y: 0.85, z: -34 }), yaw: 0 }),
      }),
    ]),
  }),
});
