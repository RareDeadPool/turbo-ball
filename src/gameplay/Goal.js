/**
 * Goal trigger sensor wrapper.
 * Uses a non-blocking Rapier sensor volume behind the goal line that only triggers once
 * per ball entry and strictly ignores vehicles or unrelated bodies.
 */
export class Goal {
  constructor(physics, spec) {
    this.spec = spec;
    this.id = spec.id;
    this.end = spec.end;
    this.defendingTeam = spec.defendingTeam;
    this.scoringTeam = spec.scoringTeam;
    this._ballInside = false;

    const { rigidBody, collider } = physics.createSensorBox({
      halfExtents: spec.halfExtents,
      position: spec.position,
      metadata: {
        type: 'goal',
        goalId: spec.id,
        end: spec.end,
        scoringTeam: spec.scoringTeam,
        defendingTeam: spec.defendingTeam,
      },
    });
    this.rigidBody = rigidBody;
    this.collider = collider;
  }

  handleSensorOverlap(entity, started) {
    if (!entity || entity.type !== 'ball') {
      return false;
    }
    if (started) {
      if (this._ballInside) {
        return false;
      }
      this._ballInside = true;
      return true;
    }
    this._ballInside = false;
    return false;
  }

  reset() {
    this._ballInside = false;
  }
}
