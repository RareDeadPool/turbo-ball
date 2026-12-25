/**
 * Arcade surface-normal car controller enabling smooth driving across flat turf,
 * concave curved ramps, vertical walls, rounded corners, and back down to the pitch.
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

    if (this._jumpCooldown > 0) {
      this._jumpCooldown = Math.max(0, this._jumpCooldown - dt);
    }

    const carForward = rotateVecByQuat({ x: 0, y: 0, z: 1 }, rot);
    const carUp = rotateVecByQuat({ x: 0, y: 1, z: 0 }, rot);

    // 1. Dual raycast: local-down probe + angled forward-down probe to anticipate concave ramps.
    const centerDir = { x: -carUp.x, y: -carUp.y, z: -carUp.z };
    const centerHit =
      this._jumpCooldown <= 0
        ? this.physics.castRay(pos, centerDir, cfg.rayLength, body)
        : null;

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
        ? this.physics.castRay(frontOrigin, frontDir, cfg.rayLength + 0.6, body)
        : null;

    const throttle = (controls.accelerate ? 1 : 0) - (controls.brake ? 1 : 0);
    const steer = (controls.steerRight ? 1 : 0) - (controls.steerLeft ? 1 : 0);
    const wantBoost = Boolean(controls.boost && this.car.boost > 0);
    const handbrake = Boolean(controls.handbrake);
    const jumpPressed = Boolean(controls.jump);

    const minDot = Math.cos((cfg.maxWallAttachAngleDeg * Math.PI) / 180);
    const isHitValid = (hit) => hit && dot(hit.normal, carUp) >= minDot;

    const validCenter = isHitValid(centerHit) ? centerHit : null;
    const validFront = isHitValid(frontHit) ? frontHit : null;

    if (validCenter) {
      this.car.grounded = true;

      // Blend surface normal with angled front probe for seamless concave curve transitions.
      let nx = validCenter.normal.x;
      let ny = validCenter.normal.y;
      let nz = validCenter.normal.z;
      if (validFront && validFront.timeOfImpact < cfg.rayLength + 0.25) {
        const w = 0.42;
        nx = nx * (1 - w) + validFront.normal.x * w;
        ny = ny * (1 - w) + validFront.normal.y * w;
        nz = nz * (1 - w) + validFront.normal.z * w;
      }
      const n = normalize({ x: nx, y: ny, z: nz });
      this.car.surfaceNormal = n;

      // Counteract world gravity while grounded and hold smooth adhesive contact onto walls/corners.
      body.setGravityScale(0, true);

      // Build tangent basis aligned with surface normal.
      const fwdDotN = dot(carForward, n);
      const fwdT = normalize({
        x: carForward.x - n.x * fwdDotN,
        y: carForward.y - n.y * fwdDotN,
        z: carForward.z - n.z * fwdDotN,
      });
      // n x fwdT points right (+X when n=+Y, fwdT=+Z).
      const rightT = normalize(cross(n, fwdT));

      let vN = dot(vel, n);
      let vF = dot(vel, fwdT);
      let vR = dot(vel, rightT);

      // Suspension spring-damper + speed-scaled wall adhesion along normal.
      const compression = cfg.rideHeight - validCenter.timeOfImpact;
      const springAccel = compression * cfg.springStiffness - vN * cfg.springDamping;
      const speed = Math.abs(vF);
      const wallFactor = 1 - Math.max(0, n.y); // 0 on flat floor, 1 on vertical wall/ceiling
      // Detach cleanly if the car loses momentum on a steep wall or ceiling overhang.
      const isInverted = n.y < -0.1;
      const shouldDetach = (isInverted && speed < 14) || (n.y < 0.35 && speed < 3.5);
      if (shouldDetach) {
        this.car.grounded = false;
        body.setGravityScale(1, true);
        return;
      }
      const speedStick = wallFactor > 0.25 ? Math.min(1, speed / 10) : 1;
      const adhesion = cfg.wallAdhesionForce * (0.4 + 0.6 * wallFactor) * speedStick;
      // Keep world gravity disabled while grounded, and apply real tangential gravity along slopes/walls.
      const gY = -9.81;
      const gDotN = gY * n.y;
      const gFwd = (0 - n.x * gDotN) * fwdT.x + (gY - n.y * gDotN) * fwdT.y + (0 - n.z * gDotN) * fwdT.z;
      const gRight = (0 - n.x * gDotN) * rightT.x + (gY - n.y * gDotN) * rightT.y + (0 - n.z * gDotN) * rightT.z;
      body.setGravityScale(0, true);
      vN += (springAccel - adhesion * 0.45) * dt;
      vF += gFwd * dt;
      vR += gRight * dt;

      // Forward drive / braking / boost.
      this.car.isBoosting = wantBoost;
      if (wantBoost) {
        this.car.boost = Math.max(0, this.car.boost - cfg.boostBurnRate * dt);
        vF += cfg.boostAcceleration * dt;
      } else if (throttle > 0) {
        vF += cfg.acceleration * dt;
      } else if (throttle < 0) {
        vF -= cfg.brakeAcceleration * dt;
      } else {
        // Strong rolling drag on flat ground; lighter on steep walls so gravity returns coasting cars down.
        const slopeScale = 0.12 + 0.88 * Math.max(0, n.y);
        const drag = Math.min(Math.abs(vF), cfg.coastDrag * slopeScale * dt);
        vF -= Math.sign(vF) * drag;
      }

      const maxSpd = wantBoost ? cfg.boostMaxSpeed : cfg.maxSpeed;
      vF = Math.max(-maxSpd * 0.55, Math.min(maxSpd, vF));

      // Lateral tire grip (reduced slightly for handbrake powerslides).
      const grip = handbrake ? cfg.handbrakeGrip : cfg.lateralGrip;
      vR *= Math.exp(-grip * dt);

      // Jump impulse along current surface normal (works off floor AND off vertical walls!).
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

      // Align chassis up with surface normal and steer smoothly around surface normal.
      const alignErr = cross(carUp, n);
      const reverseFlip = vF < -1.2 ? -1 : 1;
      const turnBlend = Math.min(1, 0.35 + Math.abs(vF) / 10);
      const yawRate = -steer * reverseFlip * cfg.steerRate * (handbrake ? 1.35 : 1) * turnBlend;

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

    // Airborne state: full gravity + optional air boost & steering yaw.
    this.car.grounded = false;
    body.setGravityScale(1, true);
    this.car.isBoosting = wantBoost;

    let vx = vel.x;
    let vy = vel.y;
    let vz = vel.z;
    if (wantBoost) {
      this.car.boost = Math.max(0, this.car.boost - cfg.boostBurnRate * dt);
      vx += carForward.x * cfg.boostAcceleration * 0.65 * dt;
      vy += carForward.y * cfg.boostAcceleration * 0.65 * dt;
      vz += carForward.z * cfg.boostAcceleration * 0.65 * dt;
      body.setLinvel({ x: vx, y: vy, z: vz }, true);
    }

    // Gentle air yaw + upright stabilization torque when close to ground/falling
    const worldUp = { x: 0, y: 1, z: 0 };
    const uprightErr = cross(carUp, worldUp);
    const airYaw = -steer * cfg.airTurnRate;
    body.setAngvel(
      {
        x: ang.x * 0.94 + uprightErr.x * 0.25,
        y: ang.y * 0.94 + airYaw * 0.14,
        z: ang.z * 0.94 + uprightErr.z * 0.25,
      },
      true,
    );
  }
}
