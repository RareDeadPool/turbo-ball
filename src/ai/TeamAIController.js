/**
 * Upgraded role-based 1v1 / 2v2 Team AI Controller (zero physics cheating).
 *
 * Drives strictly through standard CarController inputs:
 * - Dynamic Striker / Support rotation every ~220ms (strict closest-car kickoff override).
 * - Explosive kickoff rushes with timed dodge flips & corner-boost Support routing.
 * - Multi-step ball prediction with bounce/wall-rebound & landing-zone interception.
 * - Open-corner goalie-aware shot placement + side-wall corner clears (own-goal prevention).
 * - Wide shadow-defense rotation loops around the ball toward back-post.
 * - Reactive goal-line jump/dodge saves & upright airborne recovery (air roll + pitch).
 * - Dual-tier boost routing (large pads off-ball + en-route small pads).
 * - Deterministic per-bot personality variance across Rookie / Pro / All-Star tiers.
 */
export const AI_DIFFICULTIES = Object.freeze({
  rookie: Object.freeze({
    id: 'rookie',
    label: 'Rookie',
    predictSteps: 8,
    landingSteps: 0,
    boostThreshold: 22,
    boostMaxSpeed: 33,
    flipRange: 7.8,
    flipCooldown: 2.9,
    allowPadRouting: false,
    allowSmallPadNudge: false,
    openCornerAim: false,
    kickoffFlip: false,
    jumpSaves: false,
    airRecover: false,
    unflipDelay: 0.72,
    unflipCooldown: 1.05,
    steerDeadzone: 0.14,
    reactionLag: 0.16,
  }),
  pro: Object.freeze({
    id: 'pro',
    label: 'Pro',
    predictSteps: 26,
    landingSteps: 44,
    boostThreshold: 8,
    boostMaxSpeed: 47,
    flipRange: 6.4,
    flipCooldown: 1.35,
    allowPadRouting: true,
    allowSmallPadNudge: true,
    openCornerAim: true,
    kickoffFlip: true,
    jumpSaves: true,
    airRecover: true,
    unflipDelay: 0.34,
    unflipCooldown: 0.72,
    steerDeadzone: 0.068,
    reactionLag: 0.035,
  }),
  allstar: Object.freeze({
    id: 'allstar',
    label: 'All-Star',
    predictSteps: 40,
    landingSteps: 64,
    boostThreshold: 2,
    boostMaxSpeed: 54,
    flipRange: 6.9,
    flipCooldown: 0.92,
    allowPadRouting: true,
    allowSmallPadNudge: true,
    openCornerAim: true,
    kickoffFlip: true,
    jumpSaves: true,
    airRecover: true,
    unflipDelay: 0.16,
    unflipCooldown: 0.58,
    steerDeadzone: 0.04,
    reactionLag: 0.0,
  }),
});

function hashString(str = '') {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}

function rotateVec(vx, vy, vz, q) {
  const tx = 2 * (q.y * vz - q.z * vy);
  const ty = 2 * (q.z * vx - q.x * vz);
  const tz = 2 * (q.x * vy - q.y * vx);
  return {
    x: vx + q.w * tx + (q.y * tz - q.z * ty),
    y: vy + q.w * ty + (q.z * tx - q.x * tz),
    z: vz + q.w * tz + (q.x * ty - q.y * tx),
  };
}

export class TeamAIController {
  constructor(arena, { difficulty = 'pro', boostPadSpecs = [] } = {}) {
    this.arena = arena;
    this.boostPadSpecs = boostPadSpecs;
    this.difficulty = AI_DIFFICULTIES[difficulty] ?? AI_DIFFICULTIES.pro;

    this._roleTimer = 0;
    this._roles = new Map(); // carId -> 'striker' | 'support'
    this._botStates = new Map();
    this._stats = { flips: 0, saves: 0, airRecovers: 0, unflips: 0, padRoutes: 0 };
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
      s.flippedTimer = 0;
      s.unflipCooldown = 0;
      s.reactionTimer = 0;
      s.lastAction = 'idle';
    }
  }

  clearBots() {
    this._roles.clear();
    this._botStates.clear();
  }

  getDebugStats() {
    return { ...this._stats };
  }

  _getBotState(id) {
    let s = this._botStates.get(id);
    if (!s) {
      const seed = hashString(id);
      s = {
        flipCooldown: 0,
        pendingFlip: 0,
        stuckTimer: 0,
        reverseTimer: 0,
        flippedTimer: 0,
        unflipCooldown: 0,
        reactionTimer: 0,
        cachedTarget: { x: 0, z: 0 },
        lastAction: 'idle',
        personality: {
          aggression: 0.88 + seed * 0.24,      // 0.88 .. 1.12
          boostHunger: 28 + Math.round(seed * 16), // 28 .. 44
          preferredPost: seed > 0.5 ? 1 : -1,
        },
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
        vx *= 0.96;
        vz *= 0.96;
      }
      if (x > halfW) {
        x = halfW;
        vx = -Math.abs(vx) * 0.72;
      } else if (x < -halfW) {
        x = -halfW;
        vx = Math.abs(vx) * 0.72;
      }
      if (z > halfL && Math.abs(x) > 8.6) {
        z = halfL;
        vz = -Math.abs(vz) * 0.72;
      } else if (z < -halfL && Math.abs(x) > 8.6) {
        z = -halfL;
        vz = Math.abs(vz) * 0.72;
      }
    }
    return { x, y, z, vx, vy, vz };
  }

  /** Simulates ahead until a high airborne ball drops back to car-reachable height. */
  predictLanding(ballState, maxSteps) {
    if (maxSteps <= 0 || ballState.position.y <= 3.8) {
      return this.predictBall(ballState, Math.min(20, this.difficulty.predictSteps));
    }
    const dt = 0.03;
    const halfW = this.arena.width * 0.5 - 2.0;
    const halfL = this.arena.length * 0.5 - 2.0;
    let { x, y, z } = ballState.position;
    let { x: vx, y: vy, z: vz } = ballState.linearVelocity;

    for (let i = 0; i < maxSteps; i++) {
      vy -= 9.81 * dt;
      x += vx * dt;
      y += vy * dt;
      z += vz * dt;
      if (x > halfW) { x = halfW; vx = -Math.abs(vx) * 0.72; }
      else if (x < -halfW) { x = -halfW; vx = Math.abs(vx) * 0.72; }
      if (z > halfL && Math.abs(x) > 8.6) { z = halfL; vz = -Math.abs(vz) * 0.72; }
      else if (z < -halfL && Math.abs(x) > 8.6) { z = -halfL; vz = Math.abs(vz) * 0.72; }
      if (y <= 3.4) {
        return { x, y: Math.max(2.0, y), z, vx, vy, vz };
      }
    }
    return { x, y: Math.max(2.0, y), z, vx, vy, vz };
  }

  /** Evaluates all active cars every ~220ms to assign clean striker / support roles per team. */
  _updateRoles(entries, ballState, isKickoff) {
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
        if (isKickoff) {
          // Strict closest-car kickoff rule (no human bias hesitation!)
          return { id: e.car.id, cost: dBall };
        }
        const behindBall = (ballState.position.z - p.z) * attackSign > 1.2;
        const v = e.car.currState.linearVelocity;
        const approachingSpeed = (v.x * (ballState.position.x - p.x) + v.z * (ballState.position.z - p.z)) / Math.max(1, dBall);
        let cost = dBall - Math.max(-6, Math.min(8, approachingSpeed * 0.35)) + (behindBall ? -6.5 : 10.5);
        // Low-boost off-ball bots yield slightly to teammates with boost
        if (e.car.boost < 15 && dBall > 14) cost += 6.0;
        if (!e.car.isBot) cost -= 3.0;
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
          st.flippedTimer = 0;
          st.unflipCooldown = 0;
          out.set(e.car.id, {});
        }
      }
      return out;
    }

    const isKickoff =
      Math.hypot(ballState.position.x, ballState.position.z) < 3.0 &&
      Math.hypot(ballState.linearVelocity.x, ballState.linearVelocity.z) < 1.5;

    this._roleTimer -= dt;
    if (this._roleTimer <= 0 || this._roles.size === 0 || isKickoff) {
      this._roleTimer = isKickoff ? 0.1 : 0.22;
      this._updateRoles(entries, ballState, isKickoff);
    }

    for (const entry of entries) {
      if (!entry.car.isBot) continue;
      const allies = entries.filter((o) => o.car.team === entry.car.team && o.car.id !== entry.car.id);
      const enemies = entries.filter((o) => o.car.team !== entry.car.team);
      const controls = this._computeBotControls(dt, entry, allies, enemies, ballState, activeBoostPads, isKickoff);
      out.set(entry.car.id, controls);
    }
    return out;
  }

  _pickOpenGoalX(enemies, attackGoalZ) {
    if (!this.difficulty.openCornerAim || enemies.length === 0) return 0;
    // Sample left (-5.8), center (0), right (+5.8) goal mouth and pick farthest from defenders!
    const lanes = [-5.8, -2.5, 2.5, 5.8];
    let bestX = 0;
    let bestClearance = -Infinity;
    for (const lx of lanes) {
      let minD = Infinity;
      for (const en of enemies) {
        const ep = en.car.currState.position;
        const d = Math.hypot(ep.x - lx, ep.z - attackGoalZ);
        if (d < minD) minD = d;
      }
      if (minD > bestClearance) {
        bestClearance = minD;
        bestX = lx;
      }
    }
    return bestX;
  }

  _computeBotControls(dt, entry, allies, enemies, ballState, activeBoostPads, isKickoff) {
    const { car, controller } = entry;
    const diff = this.difficulty;
    const st = this._getBotState(car.id);
    const role = this.getRole(car.id);
    const pers = st.personality;

    if (st.flipCooldown > 0) st.flipCooldown = Math.max(0, st.flipCooldown - dt);
    if (st.pendingFlip > 0) {
      st.pendingFlip -= dt;
      if (st.pendingFlip <= 0 && controller.dodgeAvailable && !car.grounded) {
        controller.queueJumpPress();
        this._stats.flips += 1;
      }
    }

    const pos = car.currState.position;
    const rot = car.currState.rotation;
    const vel = car.currState.linearVelocity;
    const speed = car.currState.speed;

    const fwd = rotateVec(0, 0, 1, rot);
    const up = rotateVec(0, 1, 0, rot);
    const right = rotateVec(1, 0, 0, rot);
    const fLen = Math.hypot(fwd.x, fwd.z) || 1;
    const carFwdX = fwd.x / fLen;
    const carFwdZ = fwd.z / fLen;

    const isFlipped = up.y < 0.45;
    if (car.grounded || up.y >= 0.55) {
      st.flippedTimer = 0;
    }
    if (st.unflipCooldown > 0) st.unflipCooldown = Math.max(0, st.unflipCooldown - dt);

    // 1. Natural upright / turtle-flip recovery so bots never get stranded on their roof or side!
    if (!car.grounded && controller.state !== 'dodging' && st.pendingFlip <= 0) {
      // Exact cross(up, worldUp) projected onto car forward/right (works from ANY angle, incl. inverted).
      const rollAxisErr = -up.z * fwd.x + up.x * fwd.z;
      const pitchAxisErr = -up.z * right.x + up.x * right.z;

      if (isFlipped && Math.abs(vel.y) < 5.5 && pos.y < 4.5) {
        st.flippedTimer += dt;
        const waitTime = (diff.unflipDelay ?? 0.34) * (0.9 + (pers.aggression - 0.88));
        if (st.flippedTimer >= waitTime && st.unflipCooldown <= 0 && controller.flipCooldown <= 0) {
          controller.queueJumpPress();
          st.flippedTimer = 0;
          st.unflipCooldown = diff.unflipCooldown ?? 0.72;
          this._stats.unflips += 1;
        }
      }

      if (diff.airRecover || isFlipped) {
        // When badly inverted (up.y <= 0.15), commit cleanly to air-rolling to the nearest side;
        // once upright enough (up.y > 0.15), level pitch too so landings are crisp on all 4 wheels.
        const deadRoll = isFlipped ? 0.04 : 0.1;
        let airRollRight = false;
        let airRollLeft = false;
        if (Math.abs(rollAxisErr) > deadRoll) {
          airRollRight = rollAxisErr > 0;
          airRollLeft = rollAxisErr < 0;
        } else if (up.y < 0.1) {
          airRollRight = pers.preferredPost > 0;
          airRollLeft = pers.preferredPost <= 0;
        }

        const standingVertical = Math.abs(fwd.y) > 0.55;
        const levelPitch = standingVertical || (up.y > 0.15 && diff.airRecover);
        this._stats.airRecovers += 1;
        st.lastAction = isFlipped ? 'unflip' : 'air-recover';
        return {
          accelerate: levelPitch && pitchAxisErr > 0.14,
          brake: levelPitch && pitchAxisErr < -0.18,
          steerLeft: isFlipped && pers.preferredPost <= 0,
          steerRight: isFlipped && pers.preferredPost > 0,
          boost: up.y > 0.85 && car.boost > 20 && isKickoff,
          handbrake: false,
          airRollLeft: !standingVertical && airRollLeft,
          airRollRight: !standingVertical && airRollRight,
        };
      }
    }

    // 2. Wall / post / wedged stuck recovery (>0.75s stalled)
    if (st.reverseTimer > 0) {
      st.reverseTimer -= dt;
      st.lastAction = 'recover';
      return {
        accelerate: false,
        brake: true,
        steerLeft: pos.x >= 0,
        steerRight: pos.x < 0,
        boost: false,
        handbrake: false,
        airRollLeft: false,
        airRollRight: false,
      };
    }
    if (speed < 1.9 && Math.abs(vel.y) < 2.5) {
      st.stuckTimer += dt;
      if (st.stuckTimer > 0.75) {
        st.stuckTimer = 0;
        if (car.grounded) {
          st.reverseTimer = 0.52;
        } else if (st.unflipCooldown <= 0 && controller.flipCooldown <= 0) {
          controller.queueJumpPress();
          st.unflipCooldown = diff.unflipCooldown ?? 0.72;
          this._stats.unflips += 1;
        }
      }
    } else {
      st.stuckTimer = 0;
    }

    const isBlue = car.team === 'blue';
    const attackSign = isBlue ? -1 : 1;
    const halfL = this.arena.length * 0.5;
    const attackGoalZ = attackSign * halfL;
    const defendGoalZ = -attackSign * halfL;

    const rawDist = Math.hypot(ballState.position.x - pos.x, ballState.position.z - pos.z);
    const dynSteps = Math.max(2, Math.min(diff.predictSteps, Math.round((rawDist / Math.max(12, speed + 8)) * 22)));
    let pred = this.predictBall(ballState, dynSteps);

    // Bounce-landing interception for high wall/aerial pops!
    if (diff.landingSteps > 0 && pred.y > 4.6 && !isKickoff) {
      pred = this.predictLanding(ballState, diff.landingSteps);
    }

    const ballInOwnHalf = pred.z * (-attackSign) > 4;
    const ballInOwnCorner = pred.z * (-attackSign) > 20 && Math.abs(pred.x) > 15;
    const urgentThreat = pred.z * (-attackSign) > 18 && ballState.linearVelocity.z * (-attackSign) > 1.8;

    // Smart shot target: clear outward along side-wall from own corner, else snipe open goal corner!
    let aimX = this._pickOpenGoalX(enemies, attackGoalZ);
    let aimZ = attackGoalZ;
    if (ballInOwnCorner) {
      aimX = pred.x >= 0 ? 25 : -25;
      aimZ = pred.z + attackSign * 24;
    }

    const toAimX = aimX - pred.x;
    const toAimZ = aimZ - pred.z;
    const aLen = Math.hypot(toAimX, toAimZ) || 1;
    const shootDirX = toAimX / aLen;
    const shootDirZ = toAimZ / aLen;

    const behindBall = (pred.z - pos.z) * attackSign > 1.1;
    const distToPred = Math.hypot(pred.x - pos.x, pred.z - pos.z);

    st.reactionTimer -= dt;
    let targetX = st.cachedTarget.x;
    let targetZ = st.cachedTarget.z;

    if (st.reactionTimer <= 0 || isKickoff || urgentThreat) {
      st.reactionTimer = diff.reactionLag;

      if (role === 'striker') {
        if (isKickoff) {
          st.lastAction = 'kickoff';
          targetX = 0;
          targetZ = 0;
        } else if (urgentThreat && !behindBall) {
          // Sprint hard to goal-line back-post to cut off shot
          st.lastAction = 'save-rotate';
          const postSide = pred.x >= 0 ? -4.8 : 4.8;
          targetX = Math.max(-7.5, Math.min(7.5, pred.x * 0.45 + postSide * 0.55));
          targetZ = defendGoalZ + attackSign * 3.8;
        } else if (behindBall) {
          // Crisp behind-ball approach aligned cleanly with open-corner shot line!
          st.lastAction = ballInOwnCorner ? 'clear' : 'shoot';
          const offset = distToPred > 18 ? 5.6 : distToPred > 9 ? 2.6 : 0.35;
          targetX = pred.x - shootDirX * offset;
          targetZ = pred.z - shootDirZ * offset;
        } else {
          // Wide shadow-rotation bubble so we NEVER poke an own-goal while looping back!
          st.lastAction = 'rotate-wide';
          const side = pos.x >= pred.x ? 1 : -1;
          targetX = pred.x + side * (distToPred < 14 ? 12.5 : 9.0);
          targetZ = pred.z - attackSign * 13.0;
        }
      } else {
        // SUPPORT / GOALIE role
        const needBoost =
          diff.allowPadRouting &&
          car.boost < pers.boostHunger &&
          !urgentThreat &&
          this.boostPadSpecs.length > 0;

        if (isKickoff) {
          // Grab closest corner full-boost pad on kickoff when available!
          const pad = diff.allowPadRouting ? this._pickLargePad(pos, pred, activeBoostPads, attackSign, allies) : null;
          if (pad) {
            st.lastAction = 'kickoff-boost';
            targetX = pad.position.x;
            targetZ = pad.position.z;
            this._stats.padRoutes += 1;
          } else {
            st.lastAction = 'kickoff-guard';
            targetX = pos.x * 0.35;
            targetZ = defendGoalZ + attackSign * 9.0;
          }
        } else if (needBoost) {
          const pad = this._pickLargePad(pos, pred, activeBoostPads, attackSign, allies);
          if (pad) {
            st.lastAction = 'get-boost';
            targetX = pad.position.x;
            targetZ = pad.position.z;
            this._stats.padRoutes += 1;
          } else {
            st.lastAction = 'shadow-mid';
            targetX = Math.max(-14, Math.min(14, pred.x * 0.35));
            targetZ = defendGoalZ + attackSign * 14;
          }
        } else if (ballInOwnHalf || urgentThreat) {
          // Back-post defense (avoids crowding same post as teammate!)
          st.lastAction = 'backpost';
          const postSign = Math.abs(pred.x) > 4 ? (pred.x > 0 ? -1 : 1) : pers.preferredPost;
          targetX = Math.max(-8.2, Math.min(8.2, pred.x * 0.32 + postSign * 4.8));
          targetZ = defendGoalZ + attackSign * 5.8;
        } else {
          // Offensive rebound shadow lane ready for passes / boomer shots
          st.lastAction = 'rebound-lane';
          targetX = Math.max(-16, Math.min(16, pred.x * 0.48));
          targetZ = pred.z - attackSign * (21 / pers.aggression);
        }
      }

      // Opportunistic small-pad nudge along rotation path (free +12 boost!)
      if (diff.allowSmallPadNudge && car.boost < 72 && !isKickoff && !urgentThreat && st.lastAction !== 'shoot') {
        const smallPad = this._pickEnRouteSmallPad(pos, targetX, targetZ, activeBoostPads);
        if (smallPad) {
          targetX = smallPad.position.x;
          targetZ = smallPad.position.z;
        }
      }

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
      if (d > 0.1 && d < 9.0) {
        const push = (1 - d / 9.0) * 10.0;
        targetX = Math.max(-28, Math.min(28, targetX + (dx / d) * push));
        targetZ = Math.max(-47, Math.min(47, targetZ + (dz / d) * push));
      }
    }

    const toTX = targetX - pos.x;
    const toTZ = targetZ - pos.z;
    const tLen = Math.hypot(toTX, toTZ) || 1;
    const dirX = toTX / tLen;
    const dirZ = toTZ / tLen;

    // Verified XZ steering against CarController: crossY < 0 => steerLeft, crossY > 0 => steerRight
    const forwardDot = carFwdX * dirX + carFwdZ * dirZ;
    const crossY = carFwdX * dirZ - carFwdZ * dirX;

    const steerLeft = crossY < -diff.steerDeadzone;
    const steerRight = crossY > diff.steerDeadzone;

    const holdingGoal = role === 'support' && tLen < 5.0 && !urgentThreat && st.lastAction === 'backpost';
    const accelerate = !holdingGoal && (forwardDot > -0.45 || tLen > 12);
    const brake = holdingGoal ? speed > 2.2 : !accelerate;
    const handbrake = car.grounded && speed > 8.5 && (forwardDot < 0.28 || Math.abs(crossY) > 0.66);
    const boost =
      !holdingGoal &&
      car.grounded &&
      car.boost > diff.boostThreshold &&
      forwardDot > 0.82 &&
      speed < diff.boostMaxSpeed &&
      ((role === 'striker' && (isKickoff || distToPred > 9 || behindBall)) ||
        urgentThreat ||
        st.lastAction === 'kickoff-boost' ||
        tLen > 17);

    // Timed low flips: kickoff strikes, power-shots, reactive jump saves & straight midfield speed-flips!
    // Never flip while already elevated (prevents soaring over the ball on contact!).
    if (st.flipCooldown <= 0 && car.grounded && pos.y < 1.35 && speed > 11.5) {
      const canKickoffFlip =
        diff.kickoffFlip &&
        isKickoff &&
        role === 'striker' &&
        forwardDot > 0.97 &&
        distToPred < 6.2 &&
        distToPred > 2.2;
      const canStrike =
        role === 'striker' &&
        !isKickoff &&
        behindBall &&
        forwardDot > 0.95 &&
        distToPred < diff.flipRange &&
        distToPred > 2.2 &&
        pred.y < 3.9;
      const canJumpSave = diff.jumpSaves && urgentThreat && distToPred < 8.5 && pred.y < 5.2 && forwardDot > 0.88;
      const canSpeedFlip =
        diff.allowPadRouting &&
        !isKickoff &&
        forwardDot > 0.99 &&
        Math.abs(targetX - pos.x) < 4.0 &&
        distToPred > 36 &&
        speed > 17 &&
        speed < 32 &&
        car.boost < 32;

      if (canKickoffFlip || canStrike || canJumpSave || canSpeedFlip) {
        controller.queueJumpPress();
        st.flipCooldown = diff.flipCooldown;
        st.pendingFlip = canJumpSave ? 0.08 : canKickoffFlip || canStrike ? 0.065 : 0.14;
        if (canJumpSave) this._stats.saves += 1;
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

  _pickLargePad(pos, pred, activeBoostPads, attackSign, allies) {
    let best = null;
    let bestScore = Infinity;
    for (const pad of this.boostPadSpecs) {
      if (pad.type !== 'large') continue;
      if (activeBoostPads && !activeBoostPads.has(pad.id)) continue;
      const padOnOwnSide = pad.position.z * (-attackSign) >= -6;
      if (!padOnOwnSide) continue;
      const dCar = Math.hypot(pad.position.x - pos.x, pad.position.z - pos.z);
      if (dCar > 40) continue;
      // Avoid stealing a full pad if a teammate is already closer to it!
      const allyCloser = allies.some((a) => Math.hypot(pad.position.x - a.car.currState.position.x, pad.position.z - a.car.currState.position.z) < dCar - 2);
      if (allyCloser) continue;
      const dBall = Math.hypot(pad.position.x - pred.x, pad.position.z - pred.z);
      const score = dCar + dBall * 0.22;
      if (score < bestScore) {
        bestScore = score;
        best = pad;
      }
    }
    return best;
  }

  _pickEnRouteSmallPad(pos, targetX, targetZ, activeBoostPads) {
    const dx = targetX - pos.x;
    const dz = targetZ - pos.z;
    const pathLen = Math.hypot(dx, dz);
    if (pathLen < 12) return null;
    const nx = dx / pathLen;
    const nz = dz / pathLen;
    let best = null;
    let bestDist = Infinity;
    for (const pad of this.boostPadSpecs) {
      if (pad.type !== 'small') continue;
      if (activeBoostPads && !activeBoostPads.has(pad.id)) continue;
      const px = pad.position.x - pos.x;
      const pz = pad.position.z - pos.z;
      const proj = px * nx + pz * nz;
      if (proj < 3 || proj > Math.min(20, pathLen - 3)) continue;
      const lat = Math.abs(px * nz - pz * nx);
      if (lat < 5.2 && proj < bestDist) {
        bestDist = proj;
        best = pad;
      }
    }
    return best;
  }
}
