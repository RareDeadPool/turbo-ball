import { Goal } from '../gameplay/Goal.js';
import { GAME_STATES } from '../game/GameStateManager.js';

function createEmptyPlayerStat(car) {
  return {
    id: car.id,
    name: car.name,
    team: car.team,
    isBot: car.isBot,
    score: 0,
    goals: 0,
    assists: 0,
    saves: 0,
    shots: 0,
    boostCollected: 0,
  };
}

/**
 * Full single-player match orchestrator across 1v1, 2v2, and Freeplay:
 * - Authentic zero-second rule at 0:00 (waits for ball to hit the floor before OT / end!)
 * - 2.8s GOAL_SCORED celebration timer + kickoff rotation counter
 * - Per-car Rocket League scoreboard stats: Score, Goals, Assists, Saves, Shots, First Touch, MVP
 * - Non-blocking Rapier goal & boost pad sensors (created once, reset cleanly on mode change)
 */
export class MatchManager {
  constructor(
    physics,
    stateManager,
    goalSensorSpecs,
    boostPadSpecs,
    {
      ballRadius = 2.0,
      goalCelebrationSeconds = 2.8,
      kickoffCountdownSeconds = 3.0,
      onCountdownTick = () => {},
      onGoalScored = () => {},
      onBoostCollected = () => {},
      onBoostPadStateChange = () => {},
      onKickoffReset = () => {},
      onOvertimeStart = () => {},
      onMatchEnd = () => {},
      onStatEvent = () => {},
    } = {},
  ) {
    this.physics = physics;
    this.fsm = stateManager;
    this.ballRadius = ballRadius;
    this.goalCelebrationSeconds = goalCelebrationSeconds;
    this.kickoffCountdownSeconds = kickoffCountdownSeconds;

    this.onCountdownTick = onCountdownTick;
    this.onGoalScored = onGoalScored;
    this.onBoostCollected = onBoostCollected;
    this.onBoostPadStateChange = onBoostPadStateChange;
    this.onKickoffReset = onKickoffReset;
    this.onOvertimeStart = onOvertimeStart;
    this.onMatchEnd = onMatchEnd;
    this.onStatEvent = onStatEvent;

    this.mode = '1v1'; // '1v1' | '2v2' | 'freeplay'
    this.durationSeconds = 180;
    this.timeRemaining = 180;
    this.overtime = false;
    this.overtimeElapsed = 0;
    this.zeroSecondActive = false;

    this.scores = { blue: 0, orange: 0 };
    this.playerStats = new Map(); // carId -> stat row
    this.kickoffIndex = 0;
    this.countdownTimer = 0;
    this._lastCountdownInt = 0;
    this.goalTimer = 0;
    this.lastGoalInfo = null;
    this.fastestGoalKmh = 0;

    this._touchHistory = []; // [{ carId, team, time }]
    this._firstTouchAwarded = false;
    this._matchTime = 0;

    this.goals = new Map();
    for (const spec of goalSensorSpecs) {
      this.goals.set(spec.id, new Goal(physics, spec));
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
      this.boostPads.set(spec.id, { spec, rigidBody, collider, active: true, cooldownRemaining: 0 });
    }
  }

  get isFreeplay() {
    return this.mode === 'freeplay';
  }

  getActiveBoostPadIds() {
    const ids = new Set();
    for (const entry of this.boostPads.values()) {
      if (entry.active) ids.add(entry.spec.id);
    }
    return ids;
  }

  getFormattedClock() {
    if (this.isFreeplay) return 'FREEPLAY';
    if (this.overtime) {
      const s = Math.floor(this.overtimeElapsed);
      return `+${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }
    const s = Math.max(0, Math.ceil(this.timeRemaining));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  registerRoster(cars) {
    this.playerStats.clear();
    for (const car of cars) {
      this.playerStats.set(car.id, createEmptyPlayerStat(car));
    }
  }

  beginMatch({ mode = '1v1', durationSeconds = 180, cars = [] }) {
    this.mode = mode;
    this.durationSeconds = durationSeconds;
    this.timeRemaining = durationSeconds;
    this.overtime = false;
    this.overtimeElapsed = 0;
    this.zeroSecondActive = false;
    this.scores = { blue: 0, orange: 0 };
    this.kickoffIndex = 0;
    this.goalTimer = 0;
    this.lastGoalInfo = null;
    this.fastestGoalKmh = 0;
    this._matchTime = 0;
    this._touchHistory = [];
    this._firstTouchAwarded = false;
    this.registerRoster(cars);
    this._resetSensors();

    if (mode === 'freeplay') {
      this.countdownTimer = 0;
      this.fsm.transition(GAME_STATES.PLAYING);
      this.onKickoffReset(this.kickoffIndex);
    } else {
      this.countdownTimer = this.kickoffCountdownSeconds;
      this._lastCountdownInt = Math.ceil(this.countdownTimer);
      this.fsm.transition(GAME_STATES.PRE_KICKOFF);
      this.onKickoffReset(this.kickoffIndex);
      this.onCountdownTick(this._lastCountdownInt);
    }
  }

  returnToMenu() {
    this.overtime = false;
    this.zeroSecondActive = false;
    this.goalTimer = 0;
    this.countdownTimer = 0;
    this._resetSensors();
    this.fsm.transition(GAME_STATES.MAIN_MENU);
  }

  recordBallTouch(carId, team) {
    const now = this._matchTime;
    const prev = this._touchHistory[0];
    if (!prev || prev.carId !== carId || now - prev.time > 0.35) {
      this._touchHistory.unshift({ carId, team, time: now });
      if (this._touchHistory.length > 6) this._touchHistory.pop();
    }

    if (!this.isFreeplay && !this._firstTouchAwarded && this.fsm.state === GAME_STATES.PLAYING) {
      this._firstTouchAwarded = true;
      const st = this.playerStats.get(carId);
      if (st) {
        st.score += 10;
        this.onStatEvent({ label: `FIRST TOUCH · ${st.name}`, team, type: 'first-touch' });
      }
    }
  }

  recordShot(carId, team) {
    if (this.isFreeplay) return;
    const st = this.playerStats.get(carId);
    if (st) {
      st.shots += 1;
      st.score += 10;
      this.onStatEvent({ label: `SHOT ON GOAL · ${st.name}`, team, type: 'shot' });
    }
  }

  recordSave(carId, team, epic = false) {
    if (this.isFreeplay) return;
    const st = this.playerStats.get(carId);
    if (st) {
      st.saves += 1;
      st.score += epic ? 75 : 50;
      this.onStatEvent({
        label: `${epic ? 'EPIC SAVE!' : 'SAVE!'} · ${st.name}`,
        team,
        type: 'save',
      });
    }
  }

  processSensorEvents(onContact = null, getBallSpeed = null) {
    this.physics.drainSensorEvents(({ sensor, entity, started }) => {
      if (!sensor) return;

      if (sensor.type === 'goal') {
        const st = this.fsm.state;
        if (st !== GAME_STATES.PLAYING && st !== GAME_STATES.OVERTIME) return;
        const goal = this.goals.get(sensor.goalId);
        if (!goal) return;
        const triggered = goal.handleSensorOverlap(entity, started);
        if (!triggered) return;

        if (this.isFreeplay) {
          this.onGoalScored({
            goalId: goal.id,
            end: goal.end,
            scoringTeam: goal.scoringTeam,
            scorerName: 'FREEPLAY',
            speedKmh: Math.round((getBallSpeed?.() ?? 0) * 3.6),
            scores: { ...this.scores },
            freeplay: true,
          });
          goal.reset();
          return;
        }

        const team = goal.scoringTeam;
        this.scores[team] += 1;
        const speedKmh = Math.round((getBallSpeed?.() ?? 0) * 3.6);
        if (speedKmh > this.fastestGoalKmh) this.fastestGoalKmh = speedKmh;

        // Credit scorer + optional assist from teammate touching within 4.5s prior!
        const scorerTouch = this._touchHistory.find((t) => t.team === team);
        const scorerStat = scorerTouch ? this.playerStats.get(scorerTouch.carId) : null;
        if (scorerStat) {
          scorerStat.goals += 1;
          scorerStat.score += 100;
        }
        let assistName = null;
        if (scorerTouch) {
          const assistTouch = this._touchHistory.find(
            (t) => t.team === team && t.carId !== scorerTouch.carId && scorerTouch.time - t.time <= 4.5,
          );
          if (assistTouch) {
            const ast = this.playerStats.get(assistTouch.carId);
            if (ast) {
              ast.assists += 1;
              ast.score += 50;
              assistName = ast.name;
              this.onStatEvent({ label: `ASSIST · ${ast.name}`, team, type: 'assist' });
            }
          }
        }

        this.lastGoalInfo = {
          goalId: goal.id,
          end: goal.end,
          scoringTeam: team,
          scorerName: scorerStat?.name ?? (team === 'blue' ? 'BLUE TEAM' : 'ORANGE TEAM'),
          assistName,
          speedKmh,
          scores: { ...this.scores },
          wasOvertime: this.overtime,
        };
        this.goalTimer = this.goalCelebrationSeconds;
        this.fsm.transition(GAME_STATES.GOAL_SCORED, this.lastGoalInfo);
        this.onGoalScored(this.lastGoalInfo);
        this.onStatEvent({ label: `GOAL! · ${this.lastGoalInfo.scorerName}`, team, type: 'goal' });
      } else if (sensor.type === 'boostPad' && started) {
        const st = this.fsm.state;
        if (st === GAME_STATES.MAIN_MENU || st === GAME_STATES.PAUSED || !entity || entity.type !== 'vehicle') return;
        const pad = this.boostPads.get(sensor.padId);
        if (!pad || !pad.active) return;

        const consumed = this.onBoostCollected({
          pad: pad.spec,
          vehicleId: entity.id,
          amount: pad.spec.amount,
        });
        if (consumed) {
          const ps = this.playerStats.get(entity.id);
          if (ps) ps.boostCollected += pad.spec.amount;
          pad.active = false;
          pad.cooldownRemaining = pad.spec.cooldown;
          this.onBoostPadStateChange(pad.spec.id, false);
        }
      }
    }, onContact);
  }

  fixedUpdate(fixedDt, ballPos = null) {
    const state = this.fsm.state;
    if (state === GAME_STATES.MAIN_MENU || state === GAME_STATES.PAUSED || state === GAME_STATES.MATCH_END) {
      return;
    }

    // Boost pad cooldowns tick continuously in match & freeplay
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

    if (this.isFreeplay) return;

    this._matchTime += fixedDt;

    if (state === GAME_STATES.GOAL_SCORED) {
      this.goalTimer -= fixedDt;
      if (this.goalTimer <= 0) {
        if (this.overtime) {
          this._finishMatch();
        } else {
          this.kickoffIndex += 1;
          this.countdownTimer = this.kickoffCountdownSeconds;
          this._lastCountdownInt = Math.ceil(this.countdownTimer);
          this._resetSensors();
          this._firstTouchAwarded = false;
          this._touchHistory = [];
          this.fsm.transition(GAME_STATES.PRE_KICKOFF);
          this.onKickoffReset(this.kickoffIndex);
          this.onCountdownTick(this._lastCountdownInt);
        }
      }
      return;
    }

    if (state === GAME_STATES.PRE_KICKOFF) {
      this.countdownTimer = Math.max(0, this.countdownTimer - fixedDt);
      const curr = Math.ceil(this.countdownTimer);
      if (curr !== this._lastCountdownInt) {
        this._lastCountdownInt = curr;
        this.onCountdownTick(curr);
      }
      if (this.countdownTimer <= 0) {
        this.fsm.transition(GAME_STATES.PLAYING);
      }
      return;
    }

    // PLAYING / OVERTIME clock
    if (this.overtime) {
      this.overtimeElapsed += fixedDt;
      return;
    }

    if (!this.zeroSecondActive) {
      this.timeRemaining = Math.max(0, this.timeRemaining - fixedDt);
      if (this.timeRemaining <= 0) {
        this.zeroSecondActive = true;
      }
    }

    // Authentic Rocket League zero-second rule: wait until ball touches the ice floor!
    if (this.zeroSecondActive) {
      const ballOnFloor = !ballPos || ballPos.y <= this.ballRadius + 0.18;
      if (ballOnFloor) {
        this.zeroSecondActive = false;
        if (this.scores.blue === this.scores.orange) {
          this.overtime = true;
          this.overtimeElapsed = 0;
          this.kickoffIndex += 1;
          this.countdownTimer = this.kickoffCountdownSeconds;
          this._lastCountdownInt = Math.ceil(this.countdownTimer);
          this._resetSensors();
          this._firstTouchAwarded = false;
          this._touchHistory = [];
          this.onOvertimeStart();
          this.fsm.transition(GAME_STATES.PRE_KICKOFF);
          this.onKickoffReset(this.kickoffIndex);
          this.onCountdownTick(this._lastCountdownInt);
        } else {
          this._finishMatch();
        }
      }
    }
  }

  _finishMatch() {
    const winner = this.scores.blue > this.scores.orange ? 'blue' : 'orange';
    const summary = this.getSummary(winner);
    this.fsm.transition(GAME_STATES.MATCH_END, summary);
    this.onMatchEnd(summary);
  }

  _resetSensors() {
    for (const g of this.goals.values()) g.reset();
    for (const pad of this.boostPads.values()) {
      if (!pad.active) {
        pad.active = true;
        pad.cooldownRemaining = 0;
        this.onBoostPadStateChange(pad.spec.id, true);
      }
    }
  }

  getRosterStats() {
    return [...this.playerStats.values()].map((r) => ({ ...r }));
  }

  getSummary(winner) {
    const rows = this.getRosterStats();
    const winners = rows.filter((r) => r.team === winner).sort((a, b) => b.score - a.score);
    const mvp = winners[0] ?? rows.sort((a, b) => b.score - a.score)[0] ?? null;
    return {
      winner,
      overtime: this.overtime,
      scores: { ...this.scores },
      rows,
      mvpId: mvp?.id ?? null,
      mvpName: mvp?.name ?? '',
      fastestGoalKmh: this.fastestGoalKmh,
    };
  }
}
