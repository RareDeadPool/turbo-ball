/**
 * 4-wheel raycast suspension + double-Space front-flip dodge state machine +
 * speed-sensitive steering, drifting, boost force, full air control, and curved-wall driving.
 *
 * Explicit state machine:
 *   'grounded' -> 'jumping' -> 'airborne' -> 'dodging' -> 'recovering' -> 'landing' -> 'grounded'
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

    this.state = 'grounded'; // grounded | jumping | airborne | dodging | recovering | landing
    this.dodgeAvailable = true;
    this.dodgeTimer = 0;
    this.airTime = 0;
    this.flipElapsed = 0;
    this.landingTimer = 0;
    this.flipCooldown = 0;
    this.steerAngle = 0;
    this._jumpCooldown = 0;
    this._jumpQueued = false;
    this._flipAxis = { x: 1, y: 0, z: 0 };
    this._flipDir = { x: 0, y: 0, z: -1 };
    this._dodgeHitActiveTimer = 0;
    this._turtleRollTimer = 0;
    this._turtleRollSign = 1;
    this._turtleAxis = { x: 0, y: 0, z: 1 };
    this.lastFlipCount = 0;
  }

  get isDodgeHitActive() {
    return this.state === 'dodging' || this._dodgeHitActiveTimer > 0;
  }

  /**
   * Call once on every distinct non-repeat Space keydown edge from InputManager.
   * Queuing guarantees fast double-taps between render and fixed physics steps are never missed.
   */
  queueJumpPress() {
    this._jumpQueued = true;
  }

  reset() {
    this.state = 'grounded';
    this.dodgeAvailable = true;
    this.dodgeTimer = 0;
    this.airTime = 0;
    this.flipElapsed = 0;
    this.landingTimer = 0;
    this.flipCooldown = 0;
    this.steerAngle = 0;
    this._jumpCooldown = 0;
    this._jumpQueued = false;
    this._dodgeHitActiveTimer = 0;
    this._turtleRollTimer = 0;
    this._turtleRollSign = 1;
    this._turtleAxis = { x: 0, y: 0, z: 1 };
    this.car.state = this.state;
  }

  fixedUpdate(dt, controls) {
    const cfg = this.config;
    const body = this.car.rigidBody;
    const pos = body.translation();
    const rot = body.rotation();
    const vel = body.linvel();
    const ang = body.angvel();

    const consumeJump = this._jumpQueued;
    this._jumpQueued = false;

    const wasGrounded = this.car.grounded;
    this.car.justLanded = false;
    this.car.landingSpeed = 0;
    this.car.justFlipped = false;

    if (this._jumpCooldown > 0) this._jumpCooldown = Math.max(0, this._jumpCooldown - dt);
    if (this.flipCooldown > 0) this.flipCooldown = Math.max(0, this.flipCooldown - dt);
    if (this._dodgeHitActiveTimer > 0) this._dodgeHitActiveTimer = Math.max(0, this._dodgeHitActiveTimer - dt);
    if (this._turtleRollTimer > 0) this._turtleRollTimer = Math.max(0, this._turtleRollTimer - dt);

    const carForward = rotateVecByQuat({ x: 0, y: 0, z: 1 }, rot);
    const carUp = rotateVecByQuat({ x: 0, y: 1, z: 0 }, rot);
    const carRight = rotateVecByQuat({ x: 1, y: 0, z: 0 }, rot);
    const downDir = { x: -carUp.x, y: -carUp.y, z: -carUp.z };

    const minDot = Math.cos((cfg.maxWallAttachAngleDeg * Math.PI) / 180);
    const isHitValid = (hit) => hit && dot(hit.normal, carUp) >= minDot;

    const offsets = this.car.wheelContactOffsets ?? [
      { x: -0.92, y: 0, z: 1.35 },
      { x: 0.92, y: 0, z: 1.35 },
      { x: -0.92, y: 0, z: -1.35 },
      { x: 0.92, y: 0, z: -1.35 },
    ];

    // 1. Per-wheel suspension raycasts (F = kx + cv).
    let validCount = 0;
    let avgNx = 0;
    let avgNy = 0;
    let avgNz = 0;
    let springSum = 0;
    const wheelCompressions = this.car.wheelStates ?? [0, 0, 0, 0];
    const wheelContacts = this.car.wheelContacts ?? [null, null, null, null];

    for (let i = 0; i < offsets.length; i++) {
      const off = rotateVecByQuat(offsets[i], rot);
      const origin = { x: pos.x + off.x, y: pos.y + off.y, z: pos.z + off.z };
      const hit =
        this._jumpCooldown <= 0
          ? this.physics.castRay(origin, downDir, cfg.rayLength, body)
          : null;

      if (isHitValid(hit)) {
        const compression = cfg.rideHeight - hit.timeOfImpact;
        wheelCompressions[i] = compression;
        wheelContacts[i] = {
          x: origin.x + downDir.x * hit.timeOfImpact,
          y: origin.y + downDir.y * hit.timeOfImpact,
          z: origin.z + downDir.z * hit.timeOfImpact,
          nx: hit.normal.x,
          ny: hit.normal.y,
          nz: hit.normal.z,
        };
        validCount += 1;
        avgNx += hit.normal.x;
        avgNy += hit.normal.y;
        avgNz += hit.normal.z;

        const relVel = {
          x: vel.x + (ang.y * off.z - ang.z * off.y),
          y: vel.y + (ang.z * off.x - ang.x * off.z),
          z: vel.z + (ang.x * off.y - ang.y * off.x),
        };
        const vWheelN = dot(relVel, hit.normal);
        springSum += compression * cfg.springStiffness - vWheelN * cfg.springDamping;
      } else {
        wheelCompressions[i] = -0.35;
        wheelContacts[i] = null;
      }
    }
    this.car.wheelStates = wheelCompressions;
    this.car.wheelContacts = wheelContacts;

    // Angled front probe to smoothly anticipate concave curved ramps.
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

    const throttle = Number.isFinite(controls.analogThrottle)
      ? Math.max(-1, Math.min(1, controls.analogThrottle))
      : (controls.accelerate ? 1 : 0) - (controls.brake ? 1 : 0);
    const rawSteer = Number.isFinite(controls.analogSteer)
      ? Math.max(-1, Math.min(1, controls.analogSteer))
      : (controls.steerRight ? 1 : 0) - (controls.steerLeft ? 1 : 0);
    const airRoll = (controls.airRollRight ? 1 : 0) - (controls.airRollLeft ? 1 : 0);
    const wantBoost = Boolean(controls.boost && this.car.boost > 0);
    const handbrake = Boolean(controls.handbrake);

    // Progressive steering interpolation (smooth fine taps, calm return-to-center).
    const steerBlend = 1 - Math.exp((rawSteer === 0 ? -9.5 : -6.8) * dt);
    this.steerAngle += (rawSteer - this.steerAngle) * steerBlend;
    this.car.steerAngle = this.steerAngle;

    // ---------------- GROUNDED ----------------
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
      if (!shouldDetach) {
        // Valid landing resets jump/dodge state cleanly!
        if (!wasGrounded) {
          this.car.justLanded = true;
          this.car.landingSpeed = Math.max(0, -vN);
          this.dodgeAvailable = true;
          this.dodgeTimer = 0;
          this.airTime = 0;
          this.flipElapsed = 0;
          this.landingTimer = cfg.landingRecovery;
          this._turtleRollTimer = 0;
          this.state = 'landing';
        } else if (this.state === 'landing') {
          this.landingTimer -= dt;
          if (this.landingTimer <= 0) {
            this.state = 'grounded';
          }
        } else {
          this.state = 'grounded';
          this.dodgeAvailable = true;
        }

        this.car.grounded = true;
        this.car.surfaceNormal = n;
        this.car.lateralSlip = Math.abs(vR);
        this.car.isHandbraking = handbrake;

        // Suspension average spring-damper + speed-scaled wall adhesion + tangential gravity.
        const springAccel = springSum / validCount;
        const speedStick = wallFactor > 0.25 ? Math.min(1, speed / 10) : 1;
        const adhesion = cfg.wallAdhesionForce * (0.4 + 0.6 * wallFactor) * speedStick;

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

        // Lateral tyre grip vs controlled powerslide drift.
        const grip = handbrake ? cfg.handbrakeGrip : cfg.lateralGrip;
        vR *= Math.exp(-grip * dt);

        // FIRST SPACE PRESS while grounded -> physics jump impulse!
        if (consumeJump && this._jumpCooldown <= 0 && this.flipCooldown <= 0) {
          vN = Math.max(vN, 0) + cfg.jumpImpulse;
          this._jumpCooldown = 0.2;
          this.state = 'jumping';
          this.airTime = 0;
          this.dodgeAvailable = true;
          this.dodgeTimer = cfg.dodgeWindow;
          this.car.grounded = false;
          this.car.justJumped = true;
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

        // Speed-sensitive non-linear steering (gentle small corrections, steady at high speed).
        const speedNorm = Math.min(1, speed / cfg.maxSpeed);
        const steerAuthority = 1 - (1 - cfg.highSpeedSteerFactor) * speedNorm;
        const steerCurve = this.steerAngle * (0.55 + 0.45 * this.steerAngle * this.steerAngle);
        const alignErr = cross(carUp, n);
        const reverseFlip = vF < -1.2 ? -1 : 1;
        const turnBlend = Math.min(1, 0.28 + speed / 10);
        const yawRate =
          -steerCurve * reverseFlip * cfg.steerRate * steerAuthority * (handbrake ? 1.22 : 1) * turnBlend;

        const damp = Math.exp(-10.5 * dt);
        body.setAngvel(
          {
            x: ang.x * damp + alignErr.x * 14 * (1 - damp) + n.x * yawRate * (1 - damp * 0.5),
            y: ang.y * damp + alignErr.y * 14 * (1 - damp) + n.y * yawRate * (1 - damp * 0.5),
            z: ang.z * damp + alignErr.z * 14 * (1 - damp) + n.z * yawRate * (1 - damp * 0.5),
          },
          true,
        );

        this.car.state = this.state;
        return;
      }
      // Detached from vertical/inverted wall: fall through to airborne + turtle-hop recovery
      // so queued jump/unflip presses are never swallowed!
    }

    // ---------------- AIRBORNE / JUMPING / DODGING / RECOVERING ----------------
    this.car.grounded = false;
    this.car.lateralSlip = 0;
    this.car.isHandbraking = false;
    this.airTime += dt;
    if (this.dodgeTimer > 0) this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
    body.setGravityScale(1, true);
    this.car.isBoosting = wantBoost;

    if (this.state === 'grounded' || this.state === 'landing') {
      // Drove off a ramp/ledge: still allow dodge briefly? No — only double-Space after jumping!
      this.state = 'airborne';
      this.dodgeAvailable = false;
    } else if (this.state === 'jumping' && this.airTime >= 0.08) {
      this.state = 'airborne';
    }

    // Natural surface self-right ("turtle hop"): if resting/sliding flipped on roof, side,
    // or standing vertically on a bumper (even inside the goal), pressing Jump pops the car
    // clear and rotates along the shortest geodesic axis back onto all 4 wheels.
    if (
      consumeJump &&
      carUp.y < 0.55 &&
      this._jumpCooldown <= 0 &&
      this.flipCooldown <= 0 &&
      this.state !== 'dodging' &&
      Math.abs(vel.y) < 5.5
    ) {
      const turtleHit =
        this.physics.castRay(pos, { x: 0, y: -1, z: 0 }, 2.55, body) ??
        this.physics.castRay(pos, carUp, 1.35, body);
      if (turtleHit) {
        const tn = turtleHit.normal;
        const vn = dot(vel, tn);
        const addLift = Math.max(0, 5.8 - vn);
        const err = cross(carUp, tn);
        const errLen = Math.hypot(err.x, err.y, err.z);
        let turtleAxis;
        let rollSign = 1;
        if (errLen > 0.25) {
          turtleAxis = { x: err.x / errLen, y: err.y / errLen, z: err.z / errLen };
          rollSign = dot(turtleAxis, carForward) >= 0 ? 1 : -1;
        } else {
          rollSign = rawSteer !== 0 ? Math.sign(rawSteer) : this._turtleRollSign;
          turtleAxis = { x: carForward.x * rollSign, y: carForward.y * rollSign, z: carForward.z * rollSign };
        }

        this._turtleRollSign = rollSign;
        this._turtleAxis = turtleAxis;
        this._turtleRollTimer = 0.44;
        this._jumpCooldown = 0.65;
        this.dodgeAvailable = false;
        this.dodgeTimer = 0;
        this.state = 'recovering';
        this.car.justJumped = true;

        body.setLinvel(
          {
            x: vel.x + tn.x * addLift,
            y: vel.y + tn.y * addLift,
            z: vel.z + tn.z * addLift,
          },
          true,
        );
        body.setAngvel(
          {
            x: turtleAxis.x * 8.6,
            y: turtleAxis.y * 8.6,
            z: turtleAxis.z * 8.6,
          },
          true,
        );
        this.car.state = this.state;
        return;
      }
    }

    // SECOND DISTINCT SPACE PRESS while airborne within dodgeWindow -> DIRECTIONAL DODGE / FRONT FLIP!
    if (
      consumeJump &&
      this.dodgeAvailable &&
      this.dodgeTimer > 0 &&
      (this.state === 'jumping' || this.state === 'airborne')
    ) {
      this.dodgeAvailable = false;
      this.dodgeTimer = 0;
      this.state = 'dodging';
      this.flipElapsed = 0;
      this.flipCooldown = cfg.flipCooldown;
      this._dodgeHitActiveTimer = cfg.flipDuration + 0.16;
      this.lastFlipCount += 1;
      this.car.justFlipped = true;

      // Compute horizontal forward & right basis vectors.
      const horizLen = Math.hypot(carForward.x, carForward.z);
      const fwdXZ = horizLen > 0.1
        ? { x: carForward.x / horizLen, y: 0, z: carForward.z / horizLen }
        : { x: carForward.x, y: carForward.y, z: carForward.z };
      const rightXZ = normalize(cross({ x: 0, y: 1, z: 0 }, fwdXZ));

      // Default neutral Space x2 = Front Flip; holding S/A/D selects Back / Side / Diagonal dodge!
      const hasDir = Math.abs(throttle) > 0 || Math.abs(rawSteer) > 0;
      const dFwd = hasDir ? throttle : 1;
      const dSide = hasDir ? -rawSteer : 0; // rightXZ points car-left when derived from up x fwd
      const dodgeDir = normalize({
        x: fwdXZ.x * dFwd + rightXZ.x * dSide,
        y: 0,
        z: fwdXZ.z * dFwd + rightXZ.z * dSide,
      });
      this._flipDir = dodgeDir;
      // Rotation axis perpendicular to dodgeDir in XZ plane (pitches nose forward/down into dodgeDir!)
      this._flipAxis = normalize(cross({ x: 0, y: 1, z: 0 }, dodgeDir));

      // Flatten vertical momentum briefly + apply genuine directional dodge impulse via Rapier!
      const mass = body.mass();
      body.setLinvel(
        {
          x: vel.x,
          y: Math.max(vel.y * 0.2, 1.5),
          z: vel.z,
        },
        true,
      );
      body.applyImpulse(
        {
          x: dodgeDir.x * cfg.forwardDodgeImpulse * mass,
          y: 1.45 * mass,
          z: dodgeDir.z * cfg.forwardDodgeImpulse * mass,
        },
        true,
      );
      body.setAngvel(
        {
          x: this._flipAxis.x * cfg.frontFlipTorque,
          y: this._flipAxis.y * cfg.frontFlipTorque,
          z: this._flipAxis.z * cfg.frontFlipTorque,
        },
        true,
      );
    }

    // Apply boost while airborne (along chassis forward axis)
    const curVel = body.linvel();
    if (wantBoost) {
      this.car.boost = Math.max(0, this.car.boost - cfg.boostBurnRate * dt);
      body.setLinvel(
        {
          x: curVel.x + carForward.x * cfg.boostAcceleration * 0.65 * dt,
          y: curVel.y + carForward.y * cfg.boostAcceleration * 0.65 * dt,
          z: curVel.z + carForward.z * cfg.boostAcceleration * 0.65 * dt,
        },
        true,
      );
    }

    if (this.state === 'dodging') {
      this.flipElapsed += dt;
      // Maintain smooth physical front-flip rotation across flipDuration (~360 deg pitch).
      const progress = Math.min(1, this.flipElapsed / cfg.flipDuration);
      const omega = cfg.frontFlipTorque * (1 - 0.18 * progress);
      body.setAngvel(
        {
          x: this._flipAxis.x * omega,
          y: this._flipAxis.y * omega,
          z: this._flipAxis.z * omega,
        },
        true,
      );

      if (this.flipElapsed >= cfg.flipDuration) {
        this.state = 'recovering';
      }
    } else if (this.state === 'recovering') {
      if (this._turtleRollTimer > 0) {
        // Complete the turtle self-right rotation cleanly before blending into upright stabilization.
        if (carUp.y > 0.78) {
          this._turtleRollTimer = 0;
        } else {
          const ax = this._turtleAxis;
          body.setAngvel(
            {
              x: ax.x * 8.6 + ang.x * 0.12,
              y: ax.y * 8.6 + ang.y * 0.12,
              z: ax.z * 8.6 + ang.z * 0.12,
            },
            true,
          );
          this.car.state = this.state;
          return;
        }
      }

      // Stabilize gently upright so landings feel clean and responsive.
      const uprightErr = cross(carUp, { x: 0, y: 1, z: 0 });
      const errMag = Math.hypot(uprightErr.x, uprightErr.z);
      const inverted = carUp.y < -0.15;
      let tx = uprightErr.x;
      let tz = uprightErr.z;
      if (inverted && errMag < 0.35) {
        // Break 180-degree cross((0,-1,0), (0,1,0)) === 0 singularity by rolling sideways.
        tx += carForward.x * 0.9 * this._turtleRollSign;
        tz += carForward.z * 0.9 * this._turtleRollSign;
      }
      const k = cfg.flipRecoveryStrength * (inverted ? 0.38 : 0.16);
      body.setAngvel(
        {
          x: ang.x * 0.86 + tx * k,
          y: ang.y * 0.88 - rawSteer * cfg.airTurnRate * 0.18,
          z: ang.z * 0.86 + tz * k,
        },
        true,
      );
    } else {
      // Normal airborne pitch / yaw / roll control (smoothed to prevent over-rotation).
      const airS = cfg.airControlStrength;
      const airPitch = throttle * cfg.airTurnRate * 0.2 * airS;
      const airYaw = -rawSteer * cfg.airTurnRate * 0.18 * airS;
      const airRollRate = airRoll * cfg.airTurnRate * 0.26 * airS;
      body.setAngvel(
        {
          x: ang.x * 0.89 + carRight.x * airPitch + carUp.x * airYaw + carForward.x * airRollRate,
          y: ang.y * 0.89 + carRight.y * airPitch + carUp.y * airYaw + carForward.y * airRollRate,
          z: ang.z * 0.89 + carRight.z * airPitch + carUp.z * airYaw + carForward.z * airRollRate,
        },
        true,
      );
    }

    this.car.state = this.state;
  }
}
