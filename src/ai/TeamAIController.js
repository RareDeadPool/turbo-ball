/**
 * Smart role-based 1v1 / 2v2 Team AI Controller (zero physics cheating).
 *
 * Features:
 * - Re-evaluates team roles every ~250ms: 'STRIKER' vs 'SUPPORT' (yields to human when player is closer).
 * - Kickoff coordination: diagonal/closest car rushes ball; back car guards goal or grabs corner boost.
 * - Teammate anti-clumping separation steering so 2v2 bots never pile up.
 * - Gravity + bounce + wall-rebound multi-step ball prediction.
 * - Boost pad seeking (<25% off-ball), powerslide U-turns, and >0.8s wall/post stuck recovery.
 * - 3 difficulty tiers: 'rookie', 'pro', 'allstar'.
 */
export const AI_DIFFICULTIES = Object.freeze({
  rookie: Object.freeze({
    id: 'rookie',
    label: 'Rookie',
    predictSteps: 6,
    boostThreshold: 24,
    boostMaxSpeed: 32,
    flipRange: 8.0,
    flipCooldown: 3.1,
    allowPadRouting: false,
    steerDeadzone: 0.14,
    reactionLag: 0.14,
  }),
  pro: Object.freeze({
    id: 'pro',
    label: 'Pro',
    predictSteps: 22,
    boostThreshold: 10,
    boostMaxSpeed: 46,
    flipRange: 10.2,
    flipCooldown: 1.45,
    allowPadRouting: true,
    steerDeadzone: 0.075,
    reactionLag: 0.04,
  }),
  allstar: Object.freeze({
    id: 'allstar',
    label: 'All-Star',
    predictSteps: 36,
    boostThreshold: 4,
    boostMaxSpeed: 50,
    flipRange: 11.4,
    flipCooldown: 1.05,
    allowPadRouting: true,
    steerDeadzone: 0.045,
    reactionLag: 0.0,
  }),
});

export class TeamAIController {
  constructor(arena, { difficulty = 'pro', boostPadSpecs = [] } = {}) {
    this.arena = arena;
    this.boostPadSpecs = boostPadSpecs;
    this.difficulty = AI_DIFFICULTIES[difficulty] ?? AI_DIFFICULTIES.pro;

    this._roleTimer = 0;
    this._roles = new Map(); // carId -> 'striker' | 'support'
    this._botStates = new Map(); // carId -> per-bot timers
  }

  setDifficulty(id) {
    this.difficulty = AI_DIFFICULTIES[id] ?? AI_DIFFICULTIES.pro;
  }

  reset() {
    this._roleTimer = 0;
    this._roles.clear();
    for (const s of this._botStates.values()) {
      s.flipCooldown = 0;
      s.pendingFlip = 0;
      s.stuckTimer = 0;
      s.reverseTimer = 0;
      s.reactionTimer = 0;
    }
  }

  clearBots() {
    this._roles.clear();
    this._botStates.clear();
  }

  _getBotState(id) {
    let s = this._botStates.get(id);
    if (!s) {
      s = {
        flipCooldown: 0,
        pendingFlip: 0,
        stuckTimer: 0,
        reverseTimer: 0,
        reactionTimer: 0,
        cachedTarget: { x: 0, z: 0 },
      };
      this._botStates.set(id, s);
    }
    return s;
  }

  getRole(carId) {
    return this._roles.get(carId) ?? 'striker';
  }

  predictBall(ballState, steps) {
    const dt = 0.025;
    const halfW = this.arena.width * 0.5 - 2.0;
    const halfL = this.arena.length * 0.5 - 2.0;
    let { x, y, z } = ballState.position;
    let { x: vx, y: vy, z: vz } = ballState.linearVelocity;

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

  /** Evaluates all active cars every ~250ms to assign clean striker / support roles per team. */
  _updateRoles(entries, ballState) {
    for (const team of ['blue', 'orange']) {
      const teamEntries = entries.filter((e) => e.car.team === team);
      if (teamEntries.length === 0) continue;
      if (teamEntries.length === 1) {
        this._roles.set(teamEntries[0].car.id, 'striker');
        continue;
      }

      const attackSign = team === 'blue' ? -1 : 1; // Blue attacks -Z, Orange attacks +Z
      const scored = teamEntries.map((e) => {
        const p = e.car.currState.position;
        const dBall = Math.hypot(ballState.position.x - p.x, ballState.position.z - p.z);
        const behindBall = (ballState.position.z - p.z) * attackSign > 1.0;
        // Favor cars already behind the ball and closer to it; slight bias to human player!
        let cost = dBall + (behindBall ? -5.5 : 8.5);
        if (!e.car.isBot) cost -= 4.0;
        return { id: e.car.id, cost };
      });
      scored.sort((a, b) => a.cost - b.cost);
      this._roles.set(scored[0].id, 'striker');
      for (let i = 1; i < scored.length; i++) {
        this._roles.set(scored[i].id, 'support');
      }
    }
  }

  /** Computes control snapshots for every bot entry in the active match. */
  updateAll(dt, entries, ballState, { kickoffActive = false, activeBoostPads = null } = {}) {
    const out = new Map();
    if (kickoffActive) {
      for (const e of entries) {
        if (e.car.isBot) {
          const st = this._getBotState(e.car.id);
          st.pendingFlip = 0;
          st.stuckTimer = 0;
          st.reverseTimer = 0;
          out.set(e.car.id, {});
        }
      }
      return out;
    }

    this._roleTimer -= dt;
    if (this._roleTimer <= 0 || this._roles.size === 0) {
      this._roleTimer = 0.25;
      this._updateRoles(entries, ballState);
    }

    for (const entry of entries) {
      if (!entry.car.isBot) continue;
      const allies = entries.filter((other) => other.car.team === entry.car.team && other.car.id !== entry.car.id);
      const controls = this._computeBotControls(dt, entry, allies, ballState, activeBoostPads);
      out.set(entry.car.id, controls);
    }
    return out;
  }

  _computeBotControls(dt, entry, allies, ballState, activeBoostPads) {
    const { car, controller } = entry;
    const diff = this.difficulty;
    const st = this._getBotState(car.id);
    const role = this.getRole(car.id);

    if (st.flipCooldown > 0) st.flipCooldown = Math.max(0, st.flipCooldown - dt);
    if (st.pendingFlip > 0) {
      st.pendingFlip -= dt;
      if (st.pendingFlip <= 0 && controller.dodgeAvailable && !car.grounded) {
        controller.queueJumpPress();
      }
    }

    const pos = car.currState.position;
    const rot = car.currState.rotation;
    const speed = car.currState.speed;

    // Car local forward (+Z rotated by rigid-body quaternion)
    const fx = 2 * (rot.x * rot.z + rot.w * rot.y);
    const fz = 1 - 2 * (rot.x * rot.x + rot.y * rot.y);
    const fLen = Math.hypot(fx, fz) || 1;
    const carFwdX = fx / fLen;
    const carFwdZ = fz / fLen;

    // Wall / post stuck recovery (>0.8s at low speed)
    if (st.reverseTimer > 0) {
      st.reverseTimer -= dt;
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
    if (car.grounded && speed < 1.8) {
      st.stuckTimer += dt;
      if (st.stuckTimer > 0.8) {
        st.stuckTimer = 0;
        st.reverseTimer = 0.55;
      }
    } else {
      st.stuckTimer = 0;
    }

    // Team orientation: Blue defends +Z / attacks -Z; Orange defends -Z / attacks +Z
    const isBlue = car.team === 'blue';
    const attackSign = isBlue ? -1 : 1;
    const halfL = this.arena.length * 0.5;
    const attackGoalZ = attackSign * halfL;
    const defendGoalZ = -attackSign * halfL;

    const rawDist = Math.hypot(ballState.position.x - pos.x, ballState.position.z - pos.z);
    const dynSteps = Math.max(2, Math.min(diff.predictSteps, Math.round((rawDist / Math.max(12, speed + 8)) * 22)));
    const pred = this.predictBall(ballState, dynSteps);

    const toGoalX = -pred.x;
    const toGoalZ = attackGoalZ - pred.z;
    const bgLen = Math.hypot(toGoalX, toGoalZ) || 1;
    const shootDirX = toGoalX / bgLen;
    const shootDirZ = toGoalZ / bgLen;

    const behindBall = (pred.z - pos.z) * attackSign > 1.2;
    const distToPred = Math.hypot(pred.x - pos.x, pred.z - pos.z);
    const isKickoff = Math.hypot(ballState.position.x, ballState.position.z) < 2.5 &&
      Math.hypot(ballState.linearVelocity.x, ballState.linearVelocity.z) < 1.5;
    const ballInOwnHalf = pred.z * (-attackSign) > 6;
    const urgentThreat = pred.z * (-attackSign) > 22 && ballState.linearVelocity.z * (-attackSign) > 1.2;

    st.reactionTimer -= dt;
    let targetX = st.cachedTarget.x;
    let targetZ = st.cachedTarget.z;

    if (st.reactionTimer <= 0 || isKickoff || urgentThreat) {
      st.reactionTimer = diff.reactionLag;

      if (role === 'striker') {
        if (isKickoff) {
          targetX = 0;
          targetZ = 0;
        } else if (urgentThreat && !behindBall) {
          const postSide = pred.x >= 0 ? -5.0 : 5.0;
          targetX = Math.max(-8, Math.min(8, pred.x * 0.55 + postSide * 0.25));
          targetZ = defendGoalZ + attackSign * 3.5;
        } else if (behindBall) {
          const offset = distToPred > 16 ? 5.2 : distToPred > 8 ? 2.4 : 0.4;
          targetX = pred.x - shootDirX * offset;
          targetZ = pred.z - shootDirZ * offset;
        } else {
          const side = pos.x >= pred.x ? 1 : -1;
          targetX = pred.x + side * (distToPred < 12 ? 9.5 : 7.5);
          targetZ = pred.z - attackSign * 10.5;
        }
      } else {
        // SUPPORT / GOALIE role
        const needBoost = diff.allowPadRouting && car.boost < 25 && !urgentThreat && this.boostPadSpecs.length > 0;
        if (isKickoff) {
          // Back car grabs a close boost pad or guards net briefly on kickoff!
          targetX = pos.x * 0.35;
          targetZ = defendGoalZ + attackSign * 8.0;
        } else if (needBoost) {
          const pad = this._pickBoostPad(pos, pred, activeBoostPads, attackSign);
          if (pad) {
            targetX = pad.position.x;
            targetZ = pad.position.z;
          } else {
            targetX = Math.max(-14, Math.min(14, pred.x * 0.35));
            targetZ = defendGoalZ + attackSign * 14;
          }
        } else if (ballInOwnHalf || urgentThreat) {
          // Rotate back-post to protect the net cleanly!
          const backPostX = pred.x >= 0 ? -4.5 : 4.5;
          targetX = Math.max(-9, Math.min(9, pred.x * 0.4 + backPostX * 0.6));
          targetZ = defendGoalZ + attackSign * 6.5;
        } else {
          // Hold smart midfield support position ready for rebounds / passes
          targetX = Math.max(-16, Math.min(16, pred.x * 0.5));
          targetZ = pred.z - attackSign * 24;
        }
      }

      // Clamp target safely inside flat playable floor
      targetX = Math.max(-28, Math.min(28, targetX));
      targetZ = Math.max(-47, Math.min(47, targetZ));
      st.cachedTarget.x = targetX;
      st.cachedTarget.z = targetZ;
    }

    // Teammate anti-clumping separation steering
    for (const ally of allies) {
      const ap = ally.car.currState.position;
      const dx = pos.x - ap.x;
      const dz = pos.z - ap.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.1 && d < 8.5) {
        const push = (1 - d / 8.5) * 9.0;
        targetX = Math.max(-28, Math.min(28, targetX + (dx / d) * push));
        targetZ = Math.max(-47, Math.min(47, targetZ + (dz / d) * push));
      }
    }

    const toTX = targetX - pos.x;
    const toTZ = targetZ - pos.z;
    const tLen = Math.hypot(toTX, toTZ) || 1;
    const dirX = toTX / tLen;
    const dirZ = toTZ / tLen;

    // Verified right-handed XZ steering against CarController:
    //   crossY < 0 => steerLeft, crossY > 0 => steerRight!
    const forwardDot = carFwdX * dirX + carFwdZ * dirZ;
    const crossY = carFwdX * dirZ - carFwdZ * dirX;

    const steerLeft = crossY < -diff.steerDeadzone;
    const steerRight = crossY > diff.steerDeadzone;

    const holdingGoal = role === 'support' && tLen < 5.5 && !urgentThreat;
    const accelerate = !holdingGoal && (forwardDot > -0.45 || tLen > 12);
    const brake = holdingGoal ? speed > 2.5 : !accelerate;
    const handbrake = car.grounded && speed > 9 && (forwardDot < 0.25 || Math.abs(crossY) > 0.68);
    const boost =
      !holdingGoal &&
      car.grounded &&
      car.boost > diff.boostThreshold &&
      forwardDot > 0.84 &&
      speed < diff.boostMaxSpeed &&
      ((role === 'striker' && (isKickoff || distToPred > 10 || behindBall)) || urgentThreat || tLen > 18);

    // Timed front-flip strike (or dead-straight midfield flip when low on boost)
    if (st.flipCooldown <= 0 && car.grounded && speed > 13 && role === 'striker') {
      const canStrike = (isKickoff || behindBall) && forwardDot > 0.95 && distToPred < diff.flipRange && pred.y < 5.2;
      const canSpeedFlip =
        diff.allowPadRouting &&
        forwardDot > 0.99 &&
        Math.abs(targetX - pos.x) < 4 &&
        distToPred > 44 &&
        speed > 18 &&
        speed < 30 &&
        car.boost < 28;
      if (canStrike || canSpeedFlip) {
        controller.queueJumpPress();
        st.flipCooldown = diff.flipCooldown;
        st.pendingFlip = canStrike ? 0.13 : 0.17;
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

  _pickBoostPad(pos, pred, activeBoostPads, attackSign) {
    let best = null;
    let bestScore = Infinity;
    for (const pad of this.boostPadSpecs) {
      if (pad.type !== 'large') continue;
      if (activeBoostPads && !activeBoostPads.has(pad.id)) continue;
      // Favor pads in our own/mid half so we stay defensive
      const padOnOwnSide = pad.position.z * (-attackSign) >= -8;
      if (!padOnOwnSide) continue;
      const dCar = Math.hypot(pad.position.x - pos.x, pad.position.z - pos.z);
      const dBall = Math.hypot(pad.position.x - pred.x, pad.position.z - pred.z);
      if (dCar < 36) {
        const score = dCar + dBall * 0.25;
        if (score < bestScore) {
          bestScore = score;
          best = pad;
        }
      }
    }
    return best;
  }
}
