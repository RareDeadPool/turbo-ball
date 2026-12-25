import { Goal } from './Goal.js';

/**
 * Coordinates real Rocket League-style match flow:
 * - 3-2-1-GO! kickoff countdown
 * - 5:00 regulation match clock (pauses on goal celebrations)
 * - Golden-goal Overtime when tied at 0:00
 * - Goal trigger latching (ball-only), boost pad cooldowns/respawn, and full match reset
 */
export class Match {
  constructor(
    physics,
    goalSensorSpecs,
    boostPadSpecs,
    {
      durationSeconds = 300,
      kickoffCountdownSeconds = 3.0,
      goalResetDelay = 2.8,
      onGoalScored = () => {},
      onBoostPadStateChange = () => {},
      onBoostCollected = () => {},
      onKickoffReset = () => {},
      onCountdownTick = () => {},
      onMatchEnd = () => {},
    } = {},
  ) {
    this.physics = physics;
    this.durationSeconds = durationSeconds;
    this.kickoffCountdownSeconds = kickoffCountdownSeconds;
    this.goalResetDelay = goalResetDelay;
    this.onGoalScored = onGoalScored;
    this.onBoostPadStateChange = onBoostPadStateChange;
    this.onBoostCollected = onBoostCollected;
    this.onKickoffReset = onKickoffReset;
    this.onCountdownTick = onCountdownTick;
    this.onMatchEnd = onMatchEnd;

    this.scores = { blue: 0, orange: 0 };
    this.timeRemaining = durationSeconds;
    this.overtime = false;
    this.overtimeElapsed = 0;
    this.matchEnded = false;
    this.winner = null;

    this.countdownTimer = kickoffCountdownSeconds;
    this._lastCountdownInt = Math.ceil(kickoffCountdownSeconds);

    this.resetTimer = 0;
    this.goalLocked = false;
    this.lastEvent = null;

    this.goals = new Map();
    for (const spec of goalSensorSpecs) {
      const goal = new Goal(physics, spec);
      this.goals.set(spec.id, goal);
    }

    this.boostPads = new Map();
    for (const spec of boostPadSpecs) {
      const { rigidBody, collider } = physics.createSensorCylinder({
        halfHeight: spec.height * 0.5,
        radius: spec.radius,
        position: { x: spec.position.x, y: spec.height * 0.5, z: spec.position.z },
        metadata: {
          type: 'boostPad',
          padId: spec.id,
          padType: spec.type,
          amount: spec.amount,
        },
      });
      this.boostPads.set(spec.id, {
        spec,
        rigidBody,
        collider,
        active: true,
        cooldownRemaining: 0,
      });
    }
  }

  get isKickoffLocked() {
    return this.countdownTimer > 0 || this.matchEnded;
  }

  get activeBoostPadCount() {
    let count = 0;
    for (const entry of this.boostPads.values()) {
      if (entry.active) count += 1;
    }
    return count;
  }

  getFormattedClock() {
    if (this.overtime) {
      const s = Math.floor(this.overtimeElapsed);
      return `+${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }
    const s = Math.max(0, Math.ceil(this.timeRemaining));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  processSensorEvents(onContact = null) {
    this.physics.drainSensorEvents(({ sensor, entity, started }) => {
      if (!sensor) return;

      if (sensor.type === 'goal') {
        if (this.matchEnded) return;
        const goal = this.goals.get(sensor.goalId);
        if (!goal) return;
        const triggered = goal.handleSensorOverlap(entity, started);
        if (triggered && !this.goalLocked) {
          this.goalLocked = true;
          this.scores[goal.scoringTeam] += 1;
          this.resetTimer = this.goalResetDelay;
          this.lastEvent = {
            type: 'goal',
            goalId: goal.id,
            end: goal.end,
            scoringTeam: goal.scoringTeam,
            scores: { ...this.scores },
          };
          this.onGoalScored(this.lastEvent);

          // Golden goal wins immediately in overtime!
          if (this.overtime) {
            this.matchEnded = true;
            this.winner = goal.scoringTeam;
            this.onMatchEnd({ winner: this.winner, scores: { ...this.scores } });
          }
        }
      } else if (sensor.type === 'boostPad' && started) {
        if (!entity || entity.type !== 'vehicle') return;
        const pad = this.boostPads.get(sensor.padId);
        if (!pad || !pad.active) return;

        const consumed = this.onBoostCollected({
          pad: pad.spec,
          vehicleId: entity.id,
          amount: pad.spec.amount,
        });
        if (consumed) {
          pad.active = false;
          pad.cooldownRemaining = pad.spec.cooldown;
          this.onBoostPadStateChange(pad.spec.id, false);
          this.lastEvent = {
            type: 'boost',
            padId: pad.spec.id,
            vehicleId: entity.id,
            amount: pad.spec.amount,
          };
        }
      }
    }, onContact);
  }

  fixedUpdate(fixedDt) {
    // Boost pad cooldowns tick continuously during active play.
    for (const pad of this.boostPads.values()) {
      if (!pad.active) {
        pad.cooldownRemaining -= fixedDt;
        if (pad.cooldownRemaining <= 0) {
          pad.active = true;
          pad.cooldownRemaining = 0;
          this.onBoostPadStateChange(pad.spec.id, true);
        }
      }
    }

    if (this.matchEnded) {
      return;
    }

    // Post-goal celebration countdown before resetting to kickoff
    if (this.goalLocked && this.resetTimer > 0) {
      this.resetTimer -= fixedDt;
      if (this.resetTimer <= 0) {
        this.resetKickoff(true);
      }
      return;
    }

    // 3-2-1-GO! kickoff countdown
    if (this.countdownTimer > 0) {
      this.countdownTimer = Math.max(0, this.countdownTimer - fixedDt);
      const currentInt = Math.ceil(this.countdownTimer);
      if (currentInt !== this._lastCountdownInt) {
        this._lastCountdownInt = currentInt;
        this.onCountdownTick(currentInt); // 2, 1, 0 (GO!)
      }
      return;
    }

    // Match clock & overtime logic
    if (this.overtime) {
      this.overtimeElapsed += fixedDt;
    } else {
      this.timeRemaining = Math.max(0, this.timeRemaining - fixedDt);
      if (this.timeRemaining <= 0) {
        if (this.scores.blue === this.scores.orange) {
          this.overtime = true;
          this.overtimeElapsed = 0;
          this.onCountdownTick(-1); // Signal OVERTIME!
        } else {
          this.matchEnded = true;
          this.winner = this.scores.blue > this.scores.orange ? 'blue' : 'orange';
          this.onMatchEnd({ winner: this.winner, scores: { ...this.scores } });
        }
      }
    }
  }

  resetKickoff(withCountdown = true) {
    this.goalLocked = false;
    this.resetTimer = 0;
    this.countdownTimer = withCountdown ? this.kickoffCountdownSeconds : 0;
    this._lastCountdownInt = Math.ceil(this.countdownTimer);

    for (const goal of this.goals.values()) {
      goal.reset();
    }
    for (const pad of this.boostPads.values()) {
      if (!pad.active) {
        pad.active = true;
        pad.cooldownRemaining = 0;
        this.onBoostPadStateChange(pad.spec.id, true);
      }
    }
    this.onKickoffReset();
  }

  restartFullMatch() {
    this.scores.blue = 0;
    this.scores.orange = 0;
    this.timeRemaining = this.durationSeconds;
    this.overtime = false;
    this.overtimeElapsed = 0;
    this.matchEnded = false;
    this.winner = null;
    this.lastEvent = null;
    this.resetKickoff(true);
  }

  getDebugSummary() {
    return {
      scores: { ...this.scores },
      clock: this.getFormattedClock(),
      overtime: this.overtime,
      matchEnded: this.matchEnded,
      winner: this.winner,
      kickoffLocked: this.isKickoffLocked,
      countdown: +this.countdownTimer.toFixed(2),
      goalCount: this.goals.size,
      boostPadCount: this.boostPads.size,
      activeBoostPads: this.activeBoostPadCount,
      goalLocked: this.goalLocked,
      lastEvent: this.lastEvent ? { ...this.lastEvent } : null,
    };
  }
}
