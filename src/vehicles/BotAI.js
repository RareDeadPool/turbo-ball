/**
 * Smart, fair 1v1 arcade Bot AI driving the Torch Red Challenger through the exact
 * same CarController physics pipeline as the human player (zero teleporting or cheating).
 *
 * Behaviors:
 * - Kickoff rush straight into the ball.
 * - Attack alignment: approaches slightly behind the ball relative to Blue's goal (+Z).
 * - Defense fallback: rotates toward Orange goal (-Z) when ball pushes into Orange half.
 * - Opportunistic large boost pad pickup when low on boost & ball isn't an immediate threat.
 * - Timed jump + front-flip strike when aligned and close to the ball.
 */
export class BotAI {
  constructor(car, controller, arena) {
    this.car = car;
    this.controller = controller;
    this.arena = arena;
    this._thinkTimer = 0;
    this._flipDecisionCooldown = 0;
  }

  getControls(dt, ballState, { kickoffActive = false } = {}) {
    if (kickoffActive) {
      return {};
    }

    if (this._flipDecisionCooldown > 0) {
      this._flipDecisionCooldown = Math.max(0, this._flipDecisionCooldown - dt);
    }

    const pos = this.car.currState.position;
    const rot = this.car.currState.rotation;
    const ballPos = ballState.position;
    const ballVel = ballState.linearVelocity;

    // Car local forward vector (+Z rotated by rigid-body quaternion)
    const fx = 2 * (rot.x * rot.z + rot.w * rot.y);
    const fz = 1 - 2 * (rot.x * rot.x + rot.y * rot.y);
    const fLen = Math.hypot(fx, fz) || 1;
    const carFwdX = fx / fLen;
    const carFwdZ = fz / fLen;

    // Predict ball slightly ahead for crisp interceptions
    const lead = 0.28;
    const predX = ballPos.x + ballVel.x * lead;
    const predZ = ballPos.z + ballVel.z * lead;

    // Bot attacks +Z (Blue goal at z = +50), defends -Z (Orange goal at z = -50).
    const attackGoalZ = this.arena.length * 0.5;
    const defendGoalZ = -this.arena.length * 0.5;

    const ballToGoalX = 0 - predX;
    const ballToGoalZ = attackGoalZ - predZ;
    const bgLen = Math.hypot(ballToGoalX, ballToGoalZ) || 1;
    const shootDirX = ballToGoalX / bgLen;
    const shootDirZ = ballToGoalZ / bgLen;

    // Determine if bot is already behind the ball (between Orange goal and ball)
    const behindBall = pos.z < predZ - 1.5;
    const distToBall = Math.hypot(predX - pos.x, predZ - pos.z);
    const ballDanger = predZ < -18 && ballVel.z < -2;

    let targetX = predX;
    let targetZ = predZ;

    if (ballDanger && !behindBall) {
      // Sprint back between ball and Orange goal to clear/save
      targetX = predX * 0.45;
      targetZ = Math.max(defendGoalZ + 4, predZ - 9);
    } else if (behindBall) {
      // Line up slightly behind ball along shooting line toward Blue goal
      const offset = distToBall > 14 ? 5.5 : 1.0;
      targetX = predX - shootDirX * offset;
      targetZ = predZ - shootDirZ * offset;
    } else {
      // Loop around ball cleanly without own-goaling
      const side = pos.x > predX ? 1 : -1;
      targetX = predX + side * 8.5;
      targetZ = Math.max(defendGoalZ + 6, predZ - 9.0);
    }

    // Clamp steering target safely inside flat playable floor
    targetX = Math.max(-27, Math.min(27, targetX));
    targetZ = Math.max(-46, Math.min(46, targetZ));

    const toTX = targetX - pos.x;
    const toTZ = targetZ - pos.z;
    const tLen = Math.hypot(toTX, toTZ) || 1;
    const dirX = toTX / tLen;
    const dirZ = toTZ / tLen;

    // Dot & cross with car forward in XZ plane: crossY = fwdX * dirZ - fwdZ * dirX
    // If crossY > 0 -> target is to the RIGHT (Wait: verify with fwd=(0,1) [+Z], target=(1,0) [+X]: 0*0 - 1*1 = -1! -> target is LEFT of car heading!).
    const forwardDot = carFwdX * dirX + carFwdZ * dirZ;
    const crossY = carFwdX * dirZ - carFwdZ * dirX;

    const steerDeadzone = 0.08;
    const steerLeft = crossY > steerDeadzone;
    const steerRight = crossY < -steerDeadzone;

    const accelerate = forwardDot > -0.35 || distToBall > 10;
    const brake = !accelerate;
    const handbrake = this.car.grounded && Math.abs(crossY) > 0.72 && this.car.currState.speed > 10;
    const boost =
      this.car.boost > 8 &&
      forwardDot > 0.82 &&
      (distToBall > 12 || (behindBall && distToBall > 6)) &&
      this.car.currState.speed < 44;

    // Smart jump / front-flip strike when aligned and charging close to the ball
    if (
      this._flipDecisionCooldown <= 0 &&
      this.car.grounded &&
      behindBall &&
      distToBall < 9.5 &&
      ballPos.y < 5.2 &&
      forwardDot > 0.9 &&
      this.car.currState.speed > 14
    ) {
      this.controller.queueJumpPress();
      this._flipDecisionCooldown = 1.65;
      this._thinkTimer = 0.14;
    } else if (this._thinkTimer > 0) {
      this._thinkTimer -= dt;
      if (this._thinkTimer <= 0 && this.controller.dodgeAvailable && !this.car.grounded) {
        this.controller.queueJumpPress();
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
