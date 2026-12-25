import { Goal } from './Goal.js';

/**
 * Coordinates match scoring, goal trigger latching, boost pad sensor cooldowns,
 * and post-goal kickoff resets while keeping simulation decoupled from rendering.
 */
export class Match {
  constructor(
    physics,
    goalSensorSpecs,
    boostPadSpecs,
    {
      goalResetDelay = 2.4,
      onGoalScored = () => {},
      onBoostPadStateChange = () => {},
      onBoostCollected = () => {},
      onKickoffReset = () => {},
    } = {},
  ) {
    this.physics = physics;
    this.goalResetDelay = goalResetDelay;
    this.onGoalScored = onGoalScored;
    this.onBoostPadStateChange = onBoostPadStateChange;
    this.onBoostCollected = onBoostCollected;
    this.onKickoffReset = onKickoffReset;

    this.scores = { blue: 0, orange: 0 };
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

  get activeBoostPadCount() {
    let count = 0;
    for (const entry of this.boostPads.values()) {
      if (entry.active) count += 1;
    }
    return count;
  }

  processSensorEvents(onContact = null) {
    this.physics.drainSensorEvents(({ sensor, entity, started }) => {
      if (!sensor) return;

      if (sensor.type === 'goal') {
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
    // Update boost pad respawn cooldowns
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

    // Countdown automatic kickoff reset after a goal
    if (this.goalLocked && this.resetTimer > 0) {
      this.resetTimer -= fixedDt;
      if (this.resetTimer <= 0) {
        this.resetKickoff();
      }
    }
  }

  resetKickoff() {
    this.goalLocked = false;
    this.resetTimer = 0;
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

  getDebugSummary() {
    return {
      scores: { ...this.scores },
      goalCount: this.goals.size,
      boostPadCount: this.boostPads.size,
      activeBoostPads: this.activeBoostPadCount,
      goalLocked: this.goalLocked,
      lastEvent: this.lastEvent ? { ...this.lastEvent } : null,
    };
  }
}
