/**
 * 4-wheel raycast suspension & arcade surface-normal vehicle controller.
 *
 * Computes per-wheel spring-damper compression (F = k*x + c*v), longitudinal/lateral tyre
 * grip, powerslide drift slip, boost acceleration, jump impulse, full air pitch/yaw/roll,
 * landing detection, and smooth curved-wall / rounded-corner driving inside Rapier.
 *
 * Pure math — zero Three.js or DOM imports.
 */
function rotateVecByQuat(v, q) {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + (q.y * tz - q.z * ty),
    y: v.y + q.w * ty + (q.z * tx - q.x * tz),
    z: v.z + q.w * tz + (q.x * ty - q.y * tx),
  };
}

function dot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function normalize(v) {
  const len = Math.hypot(v.x, v.y, v.z);
  if (len < 1e-6) return { x: 0, y: 1, z: 0 };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

const WHEEL_OFFSETS = [
  { x: -0.86, y: 0, z: 1.22 }, // FL
  { x: 0.86, y: 0, z: 1.22 },  // FR
  { x: -0.86, y: 0, z: -1.22 }, // RL
  { x: 0.86, y: 0, z: -1.22 },  // RR
];

export class CarController {
  constructor(car, physics, config) {
    this.car = car;
    this.physics = physics;
    this.config = config;
    this._jumpCooldown = 0;
  }

  fixedUpdate(dt, controls) {
    const cfg = this.config;
    const body = this.car.rigidBody;
    const pos = body.translation();
    const rot = body.rotation();
    const vel = body.linvel();
    const ang = body.angvel();

    const wasGrounded = this.car.grounded;
    this.car.justLanded = false;
    this.car.landingSpeed = 0;

    if (this._jumpCooldown > 0) {
      this._jumpCooldown = Math.max(0, this._jumpCooldown - dt);
    }

    const carForward = rotateVecByQuat({ x: 0, y: 0, z: 1 }, rot);
    const carUp = rotateVecByQuat({ x: 0, y: 1, z: 0 }, rot);
    const carRight = rotateVecByQuat({ x: 1, y: 0, z: 0 }, rot);
    const downDir = { x: -carUp.x, y: -carUp.y, z: -carUp.z };

    const minDot = Math.cos((cfg.maxWallAttachAngleDeg * Math.PI) / 180);
    const isHitValid = (hit) => hit && dot(hit.normal, carUp) >= minDot;

    // 1. Cast 4 per-wheel suspension rays + angled forward probe to anticipate concave ramps.
    let validCount = 0;
    let avgNx = 0;
    let avgNy = 0;
    let avgNz = 0;
    let springSum = 0;
    const wheelCompressions = this.car.wheelStates ?? [0, 0, 0, 0];

    for (let i = 0; i < WHEEL_OFFSETS.length; i++) {
      const off = rotateVecByQuat(WHEEL_OFFSETS[i], rot);
      const origin = { x: pos.x + off.x, y: pos.y + off.y, z: pos.z + off.z };
      const hit =
        this._jumpCooldown <= 0
          ? this.physics.castRay(origin, downDir, cfg.rayLength, body)
          : null;

      if (isHitValid(hit)) {
        const compression = cfg.rideHeight - hit.timeOfImpact;
        wheelCompressions[i] = compression;
        validCount += 1;
        avgNx += hit.normal.x;
        avgNy += hit.normal.y;
        avgNz += hit.normal.z;

        // F = k*x + c*v computed per wheel using point velocity along surface normal
        const relVel = {
          x: vel.x + (ang.y * off.z - ang.z * off.y),
          y: vel.y + (ang.z * off.x - ang.x * off.z),
          z: vel.z + (ang.x * off.y - ang.y * off.x),
        };
        const vWheelN = dot(relVel, hit.normal);
        springSum += compression * cfg.springStiffness - vWheelN * cfg.springDamping;
      } else {
        wheelCompressions[i] = -0.35; // Full droop
      }
    }
    this.car.wheelStates = wheelCompressions;

    // Forward probe anticipates curved transitions before the bumper strikes the cove.
    const frontOrigin = {
      x: pos.x + carForward.x * cfg.frontProbeOffset,
      y: pos.y + carForward.y * cfg.frontProbeOffset,
      z: pos.z + carForward.z * cfg.frontProbeOffset,
    };
    const frontDir = normalize({
      x: -carUp.x * 0.78 + carForward.x * 0.62,
      y: -carUp.y * 0.78 + carForward.y * 0.62,
      z: -carUp.z * 0.78 + carForward.z * 0.62,
    });
    const frontHit =
      this._jumpCooldown <= 0
        ? this.physics.castRay(frontOrigin, frontDir, cfg.rayLength + 0.65, body)
        : null;

    const throttle = (controls.accelerate ? 1 : 0) - (controls.brake ? 1 : 0);
    const steer = (controls.steerRight ? 1 : 0) - (controls.steerLeft ? 1 : 0);
    const airRoll = (controls.airRollRight ? 1 : 0) - (controls.airRollLeft ? 1 : 0);
    const wantBoost = Boolean(controls.boost && this.car.boost > 0);
    const handbrake = Boolean(controls.handbrake);
    const jumpPressed = Boolean(controls.jump);

    if (validCount > 0) {
      let n = normalize({ x: avgNx, y: avgNy, z: avgNz });
      if (isHitValid(frontHit) && frontHit.timeOfImpact < cfg.rayLength + 0.45) {
        const w = 0.48;
        n = normalize({
          x: n.x * (1 - w) + frontHit.normal.x * w,
          y: n.y * (1 - w) + frontHit.normal.y * w,
          z: n.z * (1 - w) + frontHit.normal.z * w,
        });
      }

      const fwdDotN = dot(carForward, n);
      const fwdT = normalize({
        x: carForward.x - n.x * fwdDotN,
        y: carForward.y - n.y * fwdDotN,
        z: carForward.z - n.z * fwdDotN,
      });
      const rightT = normalize(cross(n, fwdT));

      let vN = dot(vel, n);
      let vF = dot(vel, fwdT);
      let vR = dot(vel, rightT);

      const speed = Math.abs(vF);
      const wallFactor = 1 - Math.max(0, n.y);
      const isInverted = n.y < -0.1;
      const shouldDetach = (isInverted && speed < 14) || (n.y < 0.35 && speed < 3.5);
      if (shouldDetach) {
        this.car.grounded = false;
        this.car.lateralSlip = 0;
        body.setGravityScale(1, true);
        return;
      }

      if (!wasGrounded) {
        this.car.justLanded = true;
        this.car.landingSpeed = Math.max(0, -vN);
      }

      this.car.grounded = true;
      this.car.surfaceNormal = n;
      this.car.lateralSlip = Math.abs(vR);

      // Suspension average spring-damper acceleration + speed-scaled wall adhesion.
      const springAccel = springSum / validCount;
      const speedStick = wallFactor > 0.25 ? Math.min(1, speed / 10) : 1;
      const adhesion = cfg.wallAdhesionForce * (0.4 + 0.6 * wallFactor) * speedStick;

      // Apply real tangential gravity projected onto the slope/wall plane.
      const gY = -9.81;
      const gDotN = gY * n.y;
      const gFwd = (-n.x * gDotN) * fwdT.x + (gY - n.y * gDotN) * fwdT.y + (-n.z * gDotN) * fwdT.z;
      const gRight = (-n.x * gDotN) * rightT.x + (gY - n.y * gDotN) * rightT.y + (-n.z * gDotN) * rightT.z;

      body.setGravityScale(0, true);
      vN += (springAccel - adhesion * 0.45) * dt;
      vF += gFwd * dt;
      vR += gRight * dt;

      // Boost / drive / brake / rolling resistance.
      this.car.isBoosting = wantBoost;
      if (wantBoost) {
        this.car.boost = Math.max(0, this.car.boost - cfg.boostBurnRate * dt);
        vF += cfg.boostAcceleration * dt;
      } else if (throttle > 0) {
        vF += cfg.acceleration * dt;
      } else if (throttle < 0) {
        vF -= cfg.brakeAcceleration * dt;
      } else {
        const slopeScale = 0.04 + 0.96 * Math.max(0, n.y) * Math.max(0, n.y);
        const drag = Math.min(Math.abs(vF), cfg.coastDrag * slopeScale * dt);
        vF -= Math.sign(vF) * drag;
      }

      const maxSpd = wantBoost ? cfg.boostMaxSpeed : cfg.maxSpeed;
      vF = Math.max(-maxSpd * 0.55, Math.min(maxSpd, vF));

      // Tyre lateral grip with controlled powerslide drift.
      const grip = handbrake ? cfg.handbrakeGrip : cfg.lateralGrip;
      vR *= Math.exp(-grip * dt);

      if (jumpPressed && this._jumpCooldown <= 0) {
        vN += cfg.jumpImpulse;
        this._jumpCooldown = 0.22;
        body.setGravityScale(1, true);
      }

      body.setLinvel(
        {
          x: fwdT.x * vF + rightT.x * vR + n.x * vN,
          y: fwdT.y * vF + rightT.y * vR + n.y * vN,
          z: fwdT.z * vF + rightT.z * vR + n.z * vN,
        },
        true,
      );

      // Smooth quaternion-equivalent shortest-arc alignment toward contact normal + steering yaw.
      const alignErr = cross(carUp, n);
      const reverseFlip = vF < -1.2 ? -1 : 1;
      const turnBlend = Math.min(1, 0.35 + Math.abs(vF) / 10);
      const yawRate = -steer * reverseFlip * cfg.steerRate * (handbrake ? 1.4 : 1) * turnBlend;

      const damp = Math.exp(-9.0 * dt);
      body.setAngvel(
        {
          x: ang.x * damp + alignErr.x * cfg.alignGain * (1 - damp) + n.x * yawRate * (1 - damp * 0.5),
          y: ang.y * damp + alignErr.y * cfg.alignGain * (1 - damp) + n.y * yawRate * (1 - damp * 0.5),
          z: ang.z * damp + alignErr.z * cfg.alignGain * (1 - damp) + n.z * yawRate * (1 - damp * 0.5),
        },
        true,
      );
      return;
    }

    // Airborne state: real gravity + boost + full pitch / yaw / roll air control.
    this.car.grounded = false;
    this.car.lateralSlip = 0;
    body.setGravityScale(1, true);
    this.car.isBoosting = wantBoost;

    if (wantBoost) {
      this.car.boost = Math.max(0, this.car.boost - cfg.boostBurnRate * dt);
      body.setLinvel(
        {
          x: vel.x + carForward.x * cfg.boostAcceleration * 0.65 * dt,
          y: vel.y + carForward.y * cfg.boostAcceleration * 0.65 * dt,
          z: vel.z + carForward.z * cfg.boostAcceleration * 0.65 * dt,
        },
        true,
      );
    }

    const airPitch = throttle * cfg.airTurnRate * 0.22;
    const airYaw = -steer * cfg.airTurnRate * 0.22;
    const airRollRate = airRoll * cfg.airTurnRate * 0.3;
    body.setAngvel(
      {
        x: ang.x * 0.93 + carRight.x * airPitch + carUp.x * airYaw + carForward.x * airRollRate,
        y: ang.y * 0.93 + carRight.y * airPitch + carUp.y * airYaw + carForward.y * airRollRate,
        z: ang.z * 0.93 + carRight.z * airPitch + carUp.z * airYaw + carForward.z * airRollRate,
      },
      true,
    );
  }
}
