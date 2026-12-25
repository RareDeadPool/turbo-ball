import { Goal } from './Goal.js';

function createEmptyStats() {
  return {
    goals: 0,
    shots: 0,
    saves: 0,
    boostCollected: 0,
  };
}

/**
 * Coordinates complete 1v1 Rocket League-style match flow:
 * - Pre-match lobby state (live rotating stadium until player starts)
 * - 3-2-1-GO! kickoff countdown
 * - Selectable regulation clock (1:30 / 3:00 / 5:00) + pause support
 * - Golden-goal Overtime when tied at 0:00
 * - Goal tracking with actual shot speed (km/h), Shot On Goal, Save & Boost stats
 */
export class Match {
  constructor(
    physics,
    goalSensorSpecs,
    boostPadSpecs,
    {
      durationSeconds = 180,
      kickoffCountdownSeconds = 3.0,
      goalResetDelay = 3.1,
      startInLobby = true,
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
    this.stats = { blue: createEmptyStats(), orange: createEmptyStats() };
    this.timeRemaining = durationSeconds;
    this.overtime = false;
    this.overtimeElapsed = 0;
    this.inLobby = startInLobby;
    this.paused = false;
    this.matchEnded = false;
    this.winner = null;

    this.countdownTimer = startInLobby ? 0 : kickoffCountdownSeconds;
    this._lastCountdownInt = Math.ceil(this.countdownTimer);
    this.resetTimer = 0;
    this.goalLocked = false;
    this.lastEvent = null;
    this.lastGoalSpeedKmh = 0;
    this.lastGoalTeam = null;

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
    return this.inLobby || this.paused || this.countdownTimer > 0 || this.matchEnded;
  }

  get activeBoostPadCount() {
    let count = 0;
    for (const entry of this.boostPads.values()) {
      if (entry.active) count += 1;
    }
    return count;
  }

  getActiveBoostPadIds() {
    const ids = new Set();
    for (const entry of this.boostPads.values()) {
      if (entry.active) ids.add(entry.spec.id);
    }
    return ids;
  }

  recordShot(team) {
    if (team === 'blue' || team === 'orange') this.stats[team].shots += 1;
  }

  recordSave(team) {
    if (team === 'blue' || team === 'orange') this.stats[team].saves += 1;
  }

  setDuration(seconds) {
    this.durationSeconds = seconds;
    if (this.inLobby) this.timeRemaining = seconds;
  }

  setPaused(paused) {
    if (this.inLobby || this.matchEnded) return;
    this.paused = Boolean(paused);
  }

  startMatch(durationSeconds = this.durationSeconds) {
    this.durationSeconds = durationSeconds;
    this.inLobby = false;
    this.paused = false;
    this.restartFullMatch();
  }

  returnToLobby() {
    this.inLobby = true;
    this.paused = false;
    this.matchEnded = false;
    this.goalLocked = false;
    this.countdownTimer = 0;
    this.scores.blue = 0;
    this.scores.orange = 0;
    this.stats = { blue: createEmptyStats(), orange: createEmptyStats() };
    this.timeRemaining = this.durationSeconds;
    this.overtime = false;
    this.overtimeElapsed = 0;
    this.winner = null;
    this.resetKickoff(false);
  }

  getFormattedClock() {
    if (this.overtime) {
      const s = Math.floor(this.overtimeElapsed);
      return `+${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }
    const s = Math.max(0, Math.ceil(this.timeRemaining));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  processSensorEvents(onContact = null, getBallSpeed = null) {
    this.physics.drainSensorEvents(({ sensor, entity, started }) => {
      if (!sensor) return;

      if (sensor.type === 'goal') {
        if (this.inLobby || this.matchEnded) return;
        const goal = this.goals.get(sensor.goalId);
        if (!goal) return;
        const triggered = goal.handleSensorOverlap(entity, started);
        if (triggered && !this.goalLocked) {
          this.goalLocked = true;
          this.scores[goal.scoringTeam] += 1;
          this.stats[goal.scoringTeam].goals += 1;
          const bSpd = typeof getBallSpeed === 'function' ? getBallSpeed() : 0;
          this.lastGoalSpeedKmh = Math.round(bSpd * 3.6);
          this.lastGoalTeam = goal.scoringTeam;
          this.resetTimer = this.goalResetDelay;
          this.lastEvent = {
            type: 'goal',
            goalId: goal.id,
            end: goal.end,
            scoringTeam: goal.scoringTeam,
            speedKmh: this.lastGoalSpeedKmh,
            scores: { ...this.scores },
          };
          this.onGoalScored(this.lastEvent);

          // Golden goal wins immediately in overtime!
          if (this.overtime) {
            this.matchEnded = true;
            this.winner = goal.scoringTeam;
            this.onMatchEnd({ winner: this.winner, scores: { ...this.scores }, stats: this.getStatsSnapshot() });
          }
        }
      } else if (sensor.type === 'boostPad' && started) {
        if (this.inLobby || this.paused || !entity || entity.type !== 'vehicle') return;
        const pad = this.boostPads.get(sensor.padId);
        if (!pad || !pad.active) return;

        const consumed = this.onBoostCollected({
          pad: pad.spec,
          vehicleId: entity.id,
          amount: pad.spec.amount,
        });
        if (consumed) {
          if (entity.team === 'blue' || entity.team === 'orange') {
            this.stats[entity.team].boostCollected += pad.spec.amount;
          }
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
    if (this.inLobby || this.paused) return;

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

    if (this.matchEnded) return;

    if (this.goalLocked && this.resetTimer > 0) {
      this.resetTimer -= fixedDt;
      if (this.resetTimer <= 0) {
        this.resetKickoff(true);
      }
      return;
    }

    if (this.countdownTimer > 0) {
      this.countdownTimer = Math.max(0, this.countdownTimer - fixedDt);
      const currentInt = Math.ceil(this.countdownTimer);
      if (currentInt !== this._lastCountdownInt) {
        this._lastCountdownInt = currentInt;
        this.onCountdownTick(currentInt);
      }
      return;
    }

    if (this.overtime) {
      this.overtimeElapsed += fixedDt;
    } else {
      this.timeRemaining = Math.max(0, this.timeRemaining - fixedDt);
      if (this.timeRemaining <= 0) {
        if (this.scores.blue === this.scores.orange) {
          this.overtime = true;
          this.overtimeElapsed = 0;
          this.onCountdownTick(-1);
        } else {
          this.matchEnded = true;
          this.winner = this.scores.blue > this.scores.orange ? 'blue' : 'orange';
          this.onMatchEnd({ winner: this.winner, scores: { ...this.scores }, stats: this.getStatsSnapshot() });
        }
      }
    }
  }

  resetKickoff(withCountdown = true) {
    this.goalLocked = false;
    this.resetTimer = 0;
    this.countdownTimer = withCountdown ? this.kickoffCountdownSeconds : 0;
    this._lastCountdownInt = Math.ceil(this.countdownTimer);

    for (const goal of this.goals.values()) goal.reset();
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
    this.stats = { blue: createEmptyStats(), orange: createEmptyStats() };
    this.timeRemaining = this.durationSeconds;
    this.overtime = false;
    this.overtimeElapsed = 0;
    this.matchEnded = false;
    this.paused = false;
    this.winner = null;
    this.lastEvent = null;
    this.lastGoalSpeedKmh = 0;
    this.lastGoalTeam = null;
    this.resetKickoff(true);
  }

  getStatsSnapshot() {
    return {
      blue: { ...this.stats.blue },
      orange: { ...this.stats.orange },
    };
  }

  getDebugSummary() {
    return {
      inLobby: this.inLobby,
      paused: this.paused,
      scores: { ...this.scores },
      stats: this.getStatsSnapshot(),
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
