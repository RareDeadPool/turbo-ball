import { PhysicsWorld, yawToQuaternion } from '../src/physics/PhysicsWorld.js';
import { PHYSICS_CONFIG } from '../src/physics/PhysicsConfig.js';
import {
  buildArenaGeometry,
  getGoalSensorSpecs,
  getBoostPadSpecs,
} from '../src/physics/ArenaGeometry.js';
import { CarController } from '../src/vehicles/CarController.js';
import { TeamAIController } from '../src/ai/TeamAIController.js';
import { GameStateManager, GAME_STATES } from '../src/game/GameStateManager.js';
import { MatchManager } from '../src/game/MatchManager.js';
import { getKickoffFormation } from '../src/game/SpawnFormations.js';

const round3 = (n) => Math.round(n * 1000) / 1000;
const round2 = (n) => Math.round(n * 100) / 100;

/**
 * Lightweight headless car entity matching the exact interface CarController,
 * TeamAIController, MatchManager, and SpawnFormations expect — zero Three.js/DOM.
 */
class ServerCar {
  constructor(physics, config, { id, name, team, isBot, clientId = null, carId = 'terminator', accentColor = '#00e5ff', spawn }) {
    this.physics = physics;
    this.config = config;
    this.id = id;
    this.name = name;
    this.team = team;
    this.isBot = Boolean(isBot);
    this.clientId = clientId;
    this.carId = carId;
    this.accentColor = accentColor;

    this.boost = config.boostStartAmount;
    this.grounded = false;
    this.justLanded = false;
    this.justJumped = false;
    this.justFlipped = false;
    this.landingSpeed = 0;
    this.lateralSlip = 0;
    this.isHandbraking = false;
    this.steerAngle = 0;
    this.state = 'grounded';
    this.surfaceNormal = { x: 0, y: 1, z: 0 };
    this.isBoosting = false;
    this.wheelStates = [0, 0, 0, 0];
    this.wheelContacts = [null, null, null, null];
    this.wheelContactOffsets = [
      { x: -0.96, y: 0, z: 1.38 },
      { x: 0.96, y: 0, z: 1.38 },
      { x: -0.98, y: 0, z: -1.36 },
      { x: 0.98, y: 0, z: -1.36 },
    ];

    const { rigidBody, collider } = physics.createDynamicBox({
      halfExtents: config.colliderHalfExtents,
      position: spawn.position,
      rotation: yawToQuaternion(spawn.yaw),
      friction: config.friction,
      restitution: config.restitution,
      linearDamping: config.linearDamping,
      angularDamping: config.angularDamping,
      density: config.density,
      enableCcd: true,
      metadata: { type: 'vehicle', id, team },
    });
    this.rigidBody = rigidBody;
    this.collider = collider;
    this.currState = physics.getBodyState(rigidBody);
  }

  addBoost(amount) {
    if (this.boost >= this.config.boostCapacity) return false;
    this.boost = Math.min(this.config.boostCapacity, this.boost + amount);
    return true;
  }

  captureCurrState() {
    this.currState = this.physics.getBodyState(this.rigidBody);
  }

  reset(spawn, resetBoost = true) {
    this.physics.resetBody(this.rigidBody, {
      position: spawn.position,
      rotation: yawToQuaternion(spawn.yaw),
      linearVelocity: { x: 0, y: 0, z: 0 },
      angularVelocity: { x: 0, y: 0, z: 0 },
      gravityScale: 1,
    });
    if (resetBoost) this.boost = this.config.boostStartAmount;
    this.isBoosting = false;
    this.grounded = false;
    this.justLanded = false;
    this.justJumped = false;
    this.justFlipped = false;
    this.lateralSlip = 0;
    this.isHandbraking = false;
    this.state = 'grounded';
    this.wheelStates = [0, 0, 0, 0];
    this.wheelContacts = [null, null, null, null];
    this.currState = this.physics.getBodyState(this.rigidBody);
  }

  toSnapshot() {
    const p = this.currState.position;
    const r = this.currState.rotation;
    const v = this.currState.linearVelocity;
    return {
      id: this.id,
      p: [round3(p.x), round3(p.y), round3(p.z)],
      q: [round3(r.x), round3(r.y), round3(r.z), round3(r.w)],
      v: [round2(v.x), round2(v.y), round2(v.z)],
      b: Math.round(this.boost),
      g: this.grounded ? 1 : 0,
      bo: this.isBoosting ? 1 : 0,
      hb: this.isHandbraking ? 1 : 0,
      sa: round2(this.steerAngle),
      ls: round2(this.lateralSlip),
      st: this.state,
      ws: [
        round2(this.wheelStates[0] ?? 0),
        round2(this.wheelStates[1] ?? 0),
        round2(this.wheelStates[2] ?? 0),
        round2(this.wheelStates[3] ?? 0),
      ],
    };
  }
}

/**
 * Authoritative 60Hz headless Rapier 3D match simulation shared across
 * both Random Matchmaking and Private Party multiplayer rooms.
 */
export class SimMatch {
  constructor({
    mode = '1v1',
    durationSeconds = 180,
    difficulty = 'pro',
    roster = [],
    onSnapshot = () => {},
    onMatchEnd = () => {},
  }) {
    this.mode = mode === '2v2' ? '2v2' : '1v1';
    this.durationSeconds = durationSeconds;
    this.difficulty = difficulty;
    this.rosterSpec = roster;
    this.onSnapshot = onSnapshot;
    this.onMatchEnd = onMatchEnd;

    this.fsm = new GameStateManager(GAME_STATES.MAIN_MENU);
    this.physics = null;
    this.ballBody = null;
    this.ballState = null;
    this.carEntries = [];
    this.teamAI = null;
    this.match = null;
    this.boostPadSpecs = [];
    this.inactivePads = new Set();

    this._pendingEvents = [];
    this._inputs = new Map(); // clientId -> { controls, jumpSeq }
    this._jumpSeqSeen = new Map(); // clientId -> last seq applied
    this._timeScale = 1.0;
    this._tickInterval = null;
    this._tickCount = 0;
    this._accum = 0;
    this._lastTickMs = 0;
    this._shotCooldown = 0;
    this._saveCooldown = 0;
    this._prevBallSpeed = 0;
    this._prevBallVelZ = 0;
    this._disposed = false;
    this._finished = false;
  }

  async init() {
    this.physics = new PhysicsWorld(PHYSICS_CONFIG);
    await this.physics.init();
    if (this._disposed) {
      this.physics.dispose();
      return;
    }

    const arenaData = buildArenaGeometry(PHYSICS_CONFIG.arena);
    const goalSpecs = getGoalSensorSpecs(PHYSICS_CONFIG.arena, PHYSICS_CONFIG.ball.radius);
    this.boostPadSpecs = getBoostPadSpecs(PHYSICS_CONFIG.arena, PHYSICS_CONFIG.boostPads);
    this.physics.createArenaTrimesh(arenaData.collider, PHYSICS_CONFIG.arena);

    const { rigidBody: ballBody } = this.physics.createDynamicSphere({
      radius: PHYSICS_CONFIG.ball.radius,
      position: PHYSICS_CONFIG.ball.spawnPosition,
      friction: PHYSICS_CONFIG.ball.friction,
      restitution: PHYSICS_CONFIG.ball.restitution,
      linearDamping: PHYSICS_CONFIG.ball.linearDamping,
      angularDamping: PHYSICS_CONFIG.ball.angularDamping,
      density: PHYSICS_CONFIG.ball.density,
      enableCcd: true,
      metadata: { type: 'ball', id: 'match-ball' },
    });
    this.ballBody = ballBody;
    this.ballState = this.physics.getBodyState(ballBody);

    this.teamAI = new TeamAIController(PHYSICS_CONFIG.arena, {
      difficulty: this.difficulty,
      boostPadSpecs: this.boostPadSpecs,
    });

    const defaultSpawn = { position: { x: 0, y: 0.85, z: 34 }, yaw: Math.PI };
    for (const r of this.rosterSpec) {
      const car = new ServerCar(this.physics, PHYSICS_CONFIG.vehicle, {
        ...r,
        spawn: defaultSpawn,
      });
      const controller = new CarController(car, this.physics, PHYSICS_CONFIG.vehicle);
      this.carEntries.push({ id: car.id, car, controller, controls: {} });
    }

    this.match = new MatchManager(this.physics, this.fsm, goalSpecs, this.boostPadSpecs, {
      ballRadius: PHYSICS_CONFIG.ball.radius,
      goalCelebrationSeconds: 0.785,
      kickoffCountdownSeconds: 3.0,
      onCountdownTick: (val) => this._pendingEvents.push({ t: 'countdown', val }),
      onGoalScored: (info) => {
        this._timeScale = 0.28;
        this._pendingEvents.push({ t: 'goal', info });
      },
      onBoostCollected: ({ pad, vehicleId, amount }) => {
        const entry = this.carEntries.find((e) => e.id === vehicleId);
        if (!entry) return false;
        const ok = entry.car.addBoost(amount);
        if (ok) {
          this._pendingEvents.push({
            t: 'boost',
            carId: vehicleId,
            padId: pad.id,
            large: pad.type === 'large',
            p: [round2(pad.position.x), 0.7, round2(pad.position.z)],
          });
        }
        return ok;
      },
      onBoostPadStateChange: (padId, active) => {
        if (active) this.inactivePads.delete(padId);
        else this.inactivePads.add(padId);
      },
      onKickoffReset: (idx) => this._resetKickoff(idx),
      onOvertimeStart: () => this._pendingEvents.push({ t: 'overtime' }),
      onMatchEnd: (summary) => {
        this._timeScale = 0.32;
        this._finished = true;
        this._pendingEvents.push({ t: 'matchEnd', summary });
        // Send final snapshot immediately so every client sees MATCH_END right away!
        this._emitSnapshot();
        this.onMatchEnd(summary);
      },
      onStatEvent: (ev) => this._pendingEvents.push({ t: 'feed', ev }),
    });

    this.fsm.subscribe(({ state }) => {
      if (state === GAME_STATES.GOAL_SCORED) this._timeScale = 0.28;
      else if (state === GAME_STATES.MATCH_END) this._timeScale = 0.32;
      else this._timeScale = 1.0;
    });

    this.match.beginMatch({
      mode: this.mode,
      durationSeconds: this.durationSeconds,
      cars: this.carEntries.map((e) => e.car),
    });

    this._emitSnapshot();
    this._lastTickMs = performance.now();
    this._accum = 0;
    this._tickInterval = setInterval(() => this._onInterval(), 12);
  }

  _onInterval() {
    if (this._disposed || !this.physics || !this.match) return;
    const now = performance.now();
    const rawDelta = Math.min(PHYSICS_CONFIG.maxFrameDelta, Math.max(0, (now - this._lastTickMs) / 1000));
    this._lastTickMs = now;
    this._accum += rawDelta * this._timeScale;

    const fixedDt = PHYSICS_CONFIG.fixedTimeStep;
    let steps = 0;
    while (this._accum >= fixedDt && steps < PHYSICS_CONFIG.maxSubSteps) {
      this._accum -= fixedDt;
      this._stepTick(fixedDt);
      steps += 1;
    }
    if (steps === 0 && this._pendingEvents.length > 0) {
      this._emitSnapshot();
    }
  }

  getRosterManifest() {
    return this.carEntries.map((e) => ({
      id: e.car.id,
      name: e.car.name,
      team: e.car.team,
      isBot: e.car.isBot,
      clientId: e.car.clientId,
      carId: e.car.carId,
      accentColor: e.car.accentColor,
    }));
  }

  applyClientInput(clientId, payload) {
    if (!payload) return;
    const controls = payload.controls && typeof payload.controls === 'object' ? payload.controls : {};
    const jumpSeq = Number.isInteger(payload.jumpSeq) ? payload.jumpSeq : 0;
    this._inputs.set(clientId, { controls, jumpSeq });

    const seen = this._jumpSeqSeen.get(clientId) ?? 0;
    if (jumpSeq > seen) {
      this._jumpSeqSeen.set(clientId, jumpSeq);
      const entry = this.carEntries.find((e) => e.car.clientId === clientId && !e.car.isBot);
      if (entry && !this.fsm.isDrivingLocked) {
        entry.controller.queueJumpPress();
      }
    }
  }

  convertClientToBot(clientId, botLabel = null) {
    const entry = this.carEntries.find((e) => e.car.clientId === clientId && !e.car.isBot);
    if (!entry) return false;
    entry.car.isBot = true;
    entry.car.clientId = null;
    if (botLabel) entry.car.name = botLabel;
    this._inputs.delete(clientId);
    const ps = this.match?.playerStats?.get(entry.car.id);
    if (ps) {
      ps.isBot = true;
      ps.name = entry.car.name;
    }
    this._pendingEvents.push({
      t: 'feed',
      ev: { label: `${entry.car.name} TAKEN OVER BY BOT`, team: entry.car.team },
    });
    return true;
  }

  _resetKickoff(kickoffIndex) {
    this.physics.resetBody(this.ballBody, {
      position: PHYSICS_CONFIG.spawns.ball,
      linearVelocity: { x: 0, y: 0, z: 0 },
      angularVelocity: { x: 0, y: 0, z: 0 },
    });
    this.ballState = this.physics.getBodyState(this.ballBody);
    const formation = getKickoffFormation(
      this.mode,
      kickoffIndex,
      this.carEntries.map((e) => e.car),
    );
    for (const entry of this.carEntries) {
      const sp = formation.get(entry.id) ?? { position: { x: 0, y: 0.85, z: 34 }, yaw: Math.PI };
      entry.car.reset(sp, true);
      entry.controller.reset();
    }
    this.teamAI.reset();
    this._prevBallSpeed = 0;
    this._prevBallVelZ = 0;
    this._pendingEvents.push({ t: 'kickoffReset', idx: kickoffIndex });
  }

  _handleContact({ entity1, entity2 }) {
    if (!entity1 || !entity2) return;
    const isBallCar =
      (entity1.type === 'ball' && entity2.type === 'vehicle') ||
      (entity2.type === 'ball' && entity1.type === 'vehicle');
    if (!isBallCar) return;

    const carId = entity1.type === 'vehicle' ? entity1.id : entity2.id;
    const entry = this.carEntries.find((e) => e.id === carId);
    if (!entry) return;
    const isDodgeHit = Boolean(entry.controller.isDodgeHitActive);
    const ballPos = this.ballState.position;
    const ballVel = this.ballState.linearVelocity;
    const strength = Math.min(1.0, Math.max(0.25, this.ballState.speed / 30));

    if (this.fsm.state !== GAME_STATES.GOAL_SCORED && this.fsm.state !== GAME_STATES.MATCH_END) {
      this.match.recordBallTouch(entry.id, entry.car.team);
      const ownGoalZ = entry.car.team === 'blue' ? PHYSICS_CONFIG.arena.length * 0.5 : -PHYSICS_CONFIG.arena.length * 0.5;
      const wasHeadingOwn = entry.car.team === 'blue' ? this._prevBallVelZ > 6 : this._prevBallVelZ < -6;
      const nearOwn = Math.abs(ballPos.z - ownGoalZ) < 22;
      if (wasHeadingOwn && nearOwn && this._saveCooldown <= 0) {
        this._saveCooldown = 2.6;
        this.match.recordSave(entry.id, entry.car.team, Math.abs(ballPos.z - ownGoalZ) < 12);
      } else {
        const enemyDir = entry.car.team === 'blue' ? -1 : 1;
        const speedToward = ballVel.z * enemyDir;
        if (speedToward > 13.5 && this._shotCooldown <= 0) {
          const distZ = Math.abs(enemyDir * PHYSICS_CONFIG.arena.length * 0.5 - ballPos.z);
          const tGoal = distZ / Math.max(1, speedToward);
          if (Math.abs(ballPos.x + ballVel.x * tGoal) < 11.5) {
            this._shotCooldown = 2.6;
            this.match.recordShot(entry.id, entry.car.team);
          }
        }
      }
    }

    this._pendingEvents.push({
      t: 'hit',
      carId: entry.id,
      team: entry.car.team,
      dodge: isDodgeHit ? 1 : 0,
      s: round2(strength),
      p: [round2(ballPos.x), round2(ballPos.y), round2(ballPos.z)],
    });
  }

  _stepTick(dt = PHYSICS_CONFIG.fixedTimeStep) {
    if (this._disposed || !this.physics || !this.match) return;
    this.physics.world.timestep = dt;

    if (this._shotCooldown > 0) this._shotCooldown = Math.max(0, this._shotCooldown - dt);
    if (this._saveCooldown > 0) this._saveCooldown = Math.max(0, this._saveCooldown - dt);

    const locked = this.fsm.isDrivingLocked;
    const state = this.fsm.state;

    const botControls = this.teamAI.updateAll(dt, this.carEntries, this.ballState, {
      kickoffActive: locked || state === GAME_STATES.GOAL_SCORED || state === GAME_STATES.MATCH_END,
      activeBoostPads: this.match.getActiveBoostPadIds(),
    });

    for (const entry of this.carEntries) {
      let ctrl = {};
      if (!locked && state !== GAME_STATES.MATCH_END) {
        if (entry.car.isBot) {
          ctrl = botControls.get(entry.id) ?? {};
        } else {
          ctrl = this._inputs.get(entry.car.clientId)?.controls ?? {};
        }
      }
      entry.controls = ctrl;
      entry.controller.fixedUpdate(dt, ctrl);
    }

    this.physics.step();
    this.ballState = this.physics.getBodyState(this.ballBody);
    for (const entry of this.carEntries) {
      entry.car.captureCurrState();
      if (entry.car.justJumped) this._pendingEvents.push({ t: 'jump', carId: entry.id });
      if (entry.car.justFlipped) this._pendingEvents.push({ t: 'flip', carId: entry.id });
      if (entry.car.justLanded && entry.car.landingSpeed > 3.0) {
        this._pendingEvents.push({ t: 'land', carId: entry.id, s: round2(entry.car.landingSpeed) });
      }
    }

    if (Math.abs(this.ballState.speed - this._prevBallSpeed) > 7.5) {
      this._pendingEvents.push({
        t: 'bounce',
        s: round2(Math.min(1, Math.abs(this.ballState.speed - this._prevBallSpeed) / 28)),
      });
    }
    this._prevBallSpeed = this.ballState.speed;
    this._prevBallVelZ = this.ballState.linearVelocity.z;

    this.match.processSensorEvents(
      (contact) => this._handleContact(contact),
      () => this.ballState.speed,
    );
    this.match.fixedUpdate(dt, this.ballState.position);

    this._tickCount += 1;
    // Broadcast authoritative snapshots at 30 Hz (or immediately when events occur!)
    if (this._tickCount % 2 === 0 || this._pendingEvents.length > 0) {
      this._emitSnapshot();
    }
  }

  _emitSnapshot() {
    if (this._disposed || !this.ballState || !this.match) return;
    const bp = this.ballState.position;
    const bq = this.ballState.rotation;
    const bv = this.ballState.linearVelocity;
    const bw = this.ballState.angularVelocity;

    const events = this._pendingEvents.length > 0 ? this._pendingEvents.splice(0, this._pendingEvents.length) : undefined;
    const snap = {
      type: 'snap',
      state: this.fsm.state,
      clock: this.match.getFormattedClock(),
      ot: this.match.overtime ? 1 : 0,
      sc: [this.match.scores.blue, this.match.scores.orange],
      ball: [
        round3(bp.x), round3(bp.y), round3(bp.z),
        round3(bq.x), round3(bq.y), round3(bq.z), round3(bq.w),
        round2(bv.x), round2(bv.y), round2(bv.z),
        round2(bw.x), round2(bw.y), round2(bw.z),
      ],
      cars: this.carEntries.map((e) => e.car.toSnapshot()),
      offPads: [...this.inactivePads],
      stats: this._tickCount % 15 === 0 || this._finished ? this.match.getRosterStats() : undefined,
      events,
    };
    this.onSnapshot(snap);
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    if (this._tickInterval) {
      clearInterval(this._tickInterval);
      this._tickInterval = null;
    }
    this.physics?.dispose();
    this.physics = null;
    this.carEntries = [];
    this._pendingEvents = [];
  }
}
