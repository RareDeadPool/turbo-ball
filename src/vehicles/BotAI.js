/**
 * Human-like, physics-fair 1v1 Bot AI driving the Orange Ice Charger through the
 * exact same CarController & Rapier physics pipeline as the player (zero cheating).
 *
 * Key upgrades over basic chasing:
 * - Fixed right-handed steering sign (crossY < 0 -> steerLeft, crossY > 0 -> steerRight).
 * - Multi-step ball trajectory prediction with gravity, floor bounce, and wall rebounds.
 * - 3 distinct difficulty tiers: 'rookie', 'pro', 'legend'.
 * - Fast kickoff rush with timed front-flip strike.
 * - Backpost defensive rotation when ball threatens Orange goal (-Z).
 * - Opportunistic large boost pad pickup when low on boost & ball isn't dangerous.
 * - Powerslide U-turns, anti-stuck reverse recovery, and midfield speed flips.
 */
export const BOT_DIFFICULTIES = Object.freeze({
  rookie: Object.freeze({
    id: 'rookie',
    label: 'Rookie',
    predictSteps: 6,
    boostThreshold: 22,
    boostMaxSpeed: 33,
    flipRange: 8.2,
    flipCooldown: 3.1,
    allowMidfieldFlip: false,
    allowPadRouting: false,
    steerDeadzone: 0.14,
    reactionLag: 0.12,
  }),
  pro: Object.freeze({
    id: 'pro',
    label: 'Pro',
    predictSteps: 22,
    boostThreshold: 10,
    boostMaxSpeed: 46,
    flipRange: 10.2,
    flipCooldown: 1.45,
    allowMidfieldFlip: true,
    allowPadRouting: true,
    steerDeadzone: 0.075,
    reactionLag: 0.04,
  }),
  legend: Object.freeze({
    id: 'legend',
    label: 'Legend',
    predictSteps: 36,
    boostThreshold: 4,
    boostMaxSpeed: 50,
    flipRange: 11.4,
    flipCooldown: 1.05,
    allowMidfieldFlip: true,
    allowPadRouting: true,
    steerDeadzone: 0.045,
    reactionLag: 0.0,
  }),
});

export class BotAI {
  constructor(car, controller, arena, { difficulty = 'pro', boostPadSpecs = [] } = {}) {
    this.car = car;
    this.controller = controller;
    this.arena = arena;
    this.boostPadSpecs = boostPadSpecs;
    this.difficulty = BOT_DIFFICULTIES[difficulty] ?? BOT_DIFFICULTIES.pro;

    this._flipDecisionCooldown = 0;
    this._pendingFlipTimer = 0;
    this._stuckTimer = 0;
    this._recoverReverseTimer = 0;
    this._reactionTimer = 0;
    this._cachedTarget = { x: 0, z: 0 };
  }

  setDifficulty(id) {
    this.difficulty = BOT_DIFFICULTIES[id] ?? BOT_DIFFICULTIES.pro;
  }

  reset() {
    this._flipDecisionCooldown = 0;
    this._pendingFlipTimer = 0;
    this._stuckTimer = 0;
    this._recoverReverseTimer = 0;
    this._reactionTimer = 0;
  }

  /** Simulates ball position ahead with gravity, floor bounce, and arena wall rebounds. */
  predictBall(ballState, steps) {
    const dt = 0.025;
    const halfW = this.arena.width * 0.5 - 2.0;
    const halfL = this.arena.length * 0.5 - 2.0;
    let x = ballState.position.x;
    let y = ballState.position.y;
    let z = ballState.position.z;
    let vx = ballState.linearVelocity.x;
    let vy = ballState.linearVelocity.y;
    let vz = ballState.linearVelocity.z;

    for (let i = 0; i < steps; i++) {
      vy -= 9.81 * dt;
      x += vx * dt;
      y += vy * dt;
      z += vz * dt;
      if (y < 2.0) {
        y = 2.0;
        vy = Math.abs(vy) * 0.68;
      }
      if (x > halfW) {
        x = halfW;
        vx = -Math.abs(vx) * 0.72;
      } else if (x < -halfW) {
        x = -halfW;
        vx = Math.abs(vx) * 0.72;
      }
      if (z > halfL && Math.abs(x) > 8.5) {
        z = halfL;
        vz = -Math.abs(vz) * 0.72;
      } else if (z < -halfL && Math.abs(x) > 8.5) {
        z = -halfL;
        vz = Math.abs(vz) * 0.72;
      }
    }
    return { x, y, z, vx, vy, vz };
  }

  getControls(dt, ballState, { kickoffActive = false, activeBoostPads = null } = {}) {
    if (kickoffActive) {
      this._pendingFlipTimer = 0;
      this._stuckTimer = 0;
      this._recoverReverseTimer = 0;
      return {};
    }

    const diff = this.difficulty;
    if (this._flipDecisionCooldown > 0) this._flipDecisionCooldown = Math.max(0, this._flipDecisionCooldown - dt);

    // Execute queued second-Space flip automatically once airborne
    if (this._pendingFlipTimer > 0) {
      this._pendingFlipTimer -= dt;
      if (this._pendingFlipTimer <= 0 && this.controller.dodgeAvailable && !this.car.grounded) {
        this.controller.queueJumpPress();
      }
    }

    const pos = this.car.currState.position;
    const rot = this.car.currState.rotation;
    const speed = this.car.currState.speed;

    // Car local forward (+Z rotated by rigid-body quaternion)
    const fx = 2 * (rot.x * rot.z + rot.w * rot.y);
    const fz = 1 - 2 * (rot.x * rot.x + rot.y * rot.y);
    const fLen = Math.hypot(fx, fz) || 1;
    const carFwdX = fx / fLen;
    const carFwdZ = fz / fLen;

    // Anti-stuck recovery (if pinned against wall/goalpost at very low speed)
    if (this._recoverReverseTimer > 0) {
      this._recoverReverseTimer -= dt;
      return {
        accelerate: false,
        brake: true,
        steerLeft: pos.x > 0,
        steerRight: pos.x <= 0,
        boost: false,
        handbrake: false,
        airRollLeft: false,
        airRollRight: false,
      };
    }
    if (this.car.grounded && speed < 1.8) {
      this._stuckTimer += dt;
      if (this._stuckTimer > 0.72) {
        this._stuckTimer = 0;
        this._recoverReverseTimer = 0.55;
      }
    } else {
      this._stuckTimer = 0;
    }

    // Dynamic prediction horizon based on current distance to ball
    const rawDist = Math.hypot(ballState.position.x - pos.x, ballState.position.z - pos.z);
    const dynSteps = Math.max(
      2,
      Math.min(diff.predictSteps, Math.round((rawDist / Math.max(12, speed + 8)) * 22)),
    );
    const pred = this.predictBall(ballState, dynSteps);

    // Orange bot attacks +Z (Blue goal), defends -Z (Orange goal)
    const attackGoalZ = this.arena.length * 0.5;
    const defendGoalZ = -this.arena.length * 0.5;

    const toGoalX = -pred.x;
    const toGoalZ = attackGoalZ - pred.z;
    const bgLen = Math.hypot(toGoalX, toGoalZ) || 1;
    const shootDirX = toGoalX / bgLen;
    const shootDirZ = toGoalZ / bgLen;

    const behindBall = pos.z < pred.z - 1.2;
    const distToPred = Math.hypot(pred.x - pos.x, pred.z - pos.z);
    const isKickoffRush = Math.hypot(ballState.position.x, ballState.position.z) < 2.5 && Math.hypot(ballState.linearVelocity.x, ballState.linearVelocity.z) < 1.5;
    const ballThreat = pred.z < -12 && ballState.linearVelocity.z < -2.0;
    const urgentSave = pred.z < -26 && ballState.linearVelocity.z < -1.0;

    // Rate-limit decision updates slightly on Rookie so it feels genuinely human
    this._reactionTimer -= dt;
    let targetX = this._cachedTarget.x;
    let targetZ = this._cachedTarget.z;

    if (this._reactionTimer <= 0 || isKickoffRush || urgentSave) {
      this._reactionTimer = diff.reactionLag;

      if (isKickoffRush) {
        // Straight fast kickoff through the center of the ball toward Blue's net
        targetX = 0;
        targetZ = 0;
      } else if (urgentSave && !behindBall) {
        // Sprint straight backpost to guard Orange goal mouth & make a save!
        const postSide = pred.x >= 0 ? -5.5 : 5.5;
        targetX = Math.max(-7.5, Math.min(7.5, pred.x * 0.55 + postSide * 0.25));
        targetZ = defendGoalZ + 3.2;
      } else if (ballThreat && !behindBall) {
        // Shadow / rotate wide between ball and Orange net (avoid own-goal!)
        const rotateSide = pred.x >= 0 ? -7.5 : 7.5;
        targetX = Math.max(-24, Math.min(24, pred.x * 0.45 + rotateSide * 0.55));
        targetZ = Math.max(defendGoalZ + 4.5, pred.z - 12);
      } else if (diff.allowPadRouting && this.car.boost < 32 && !urgentSave && distToPred > 24 && this.boostPadSpecs.length > 0) {
        // Opportunistically swing across nearest active large boost pad
        let bestPad = null;
        let bestScore = Infinity;
        for (const pad of this.boostPadSpecs) {
          if (pad.type !== 'large') continue;
          if (activeBoostPads && !activeBoostPads.has(pad.id)) continue;
          const dCar = Math.hypot(pad.position.x - pos.x, pad.position.z - pos.z);
          const dBall = Math.hypot(pad.position.x - pred.x, pad.position.z - pred.z);
          if (dCar < 28 && dBall < 55) {
            const score = dCar + dBall * 0.35;
            if (score < bestScore) {
              bestScore = score;
              bestPad = pad;
            }
          }
        }
        if (bestPad) {
          targetX = bestPad.position.x;
          targetZ = bestPad.position.z;
        } else {
          targetX = pred.x - shootDirX * 5.0;
          targetZ = pred.z - shootDirZ * 5.0;
        }
      } else if (behindBall) {
        // Approach behind ball along exact shooting vector toward Blue's net
        const approachOffset = distToPred > 16 ? 5.2 : distToPred > 8 ? 2.4 : 0.4;
        targetX = pred.x - shootDirX * approachOffset;
        targetZ = pred.z - shootDirZ * approachOffset;
      } else {
        // Wide arc loop back behind the ball without tapping it toward Orange's own net
        const side = pos.x >= pred.x ? 1 : -1;
        targetX = pred.x + side * (distToPred < 12 ? 9.5 : 7.5);
        targetZ = Math.max(defendGoalZ + 6, pred.z - 10.5);
      }

      targetX = Math.max(-28, Math.min(28, targetX));
      targetZ = Math.max(-47, Math.min(47, targetZ));
      this._cachedTarget.x = targetX;
      this._cachedTarget.z = targetZ;
    }

    const toTX = targetX - pos.x;
    const toTZ = targetZ - pos.z;
    const tLen = Math.hypot(toTX, toTZ) || 1;
    const dirX = toTX / tLen;
    const dirZ = toTZ / tLen;

    // Verified right-handed XZ steering against CarController:
    //   fwd = (0, 1) [+Z], target = (1, 0) [+X, LEFT of car] -> crossY = fwdX*dirZ - fwdZ*dirX = -1
    //   CarController yawRate > 0 (steerLeft) rotates +Z -> +X!
    //   Therefore: crossY < 0 => steerLeft, crossY > 0 => steerRight!
    const forwardDot = carFwdX * dirX + carFwdZ * dirZ;
    const crossY = carFwdX * dirZ - carFwdZ * dirX;

    const steerLeft = crossY < -diff.steerDeadzone;
    const steerRight = crossY > diff.steerDeadzone;

    const accelerate = forwardDot > -0.45 || distToPred > 12;
    const brake = !accelerate;
    // Powerslide sharp turns like a real player to keep rotation crisp
    const handbrake = this.car.grounded && speed > 9 && (forwardDot < 0.25 || Math.abs(crossY) > 0.68);
    const boost =
      this.car.grounded &&
      this.car.boost > diff.boostThreshold &&
      forwardDot > 0.84 &&
      speed < diff.boostMaxSpeed &&
      (isKickoffRush || urgentSave || distToPred > 10 || (behindBall && distToPred > 4));

    // Jump + front-flip strike (or dead-straight midfield flip only!)
    if (this._flipDecisionCooldown <= 0 && this.car.grounded && speed > 13) {
      const canStrike =
        (isKickoffRush || behindBall) &&
        forwardDot > 0.95 &&
        distToPred < diff.flipRange &&
        pred.y < 5.2;
      const canSpeedFlip =
        diff.allowMidfieldFlip &&
        forwardDot > 0.99 &&
        Math.abs(targetX - pos.x) < 4 &&
        distToPred > 44 &&
        speed > 18 &&
        speed < 30 &&
        this.car.boost < 28;
      if (canStrike || canSpeedFlip) {
        this.controller.queueJumpPress();
        this._flipDecisionCooldown = diff.flipCooldown;
        this._pendingFlipTimer = canStrike ? 0.13 : 0.17;
      }
    }

    return {
      accelerate,
      brake,
      steerLeft,
      steerRight,
      boost,
      handbrake,
      airRollLeft: false,
      airRollRight: false,
    };
  }
}
