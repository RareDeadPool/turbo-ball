import * as THREE from 'three';
import { CONFIG } from './Config.js';
import { GameLoop } from './GameLoop.js';
import { Renderer } from '../engine/Renderer.js';
import { QUALITY_ORDER, getQualityPreset } from '../engine/QualitySettings.js';
import { SceneManager } from '../engine/SceneManager.js';
import { ResizeManager } from '../engine/ResizeManager.js';
import { Stadium } from '../scene/Stadium.js';
import { Lighting } from '../scene/Lighting.js';
import { Camera } from '../scene/Camera.js';
import { GameCamera } from '../scene/GameCamera.js';
import { GoalEffects } from '../effects/GoalEffects.js';
import { ParticleSystem } from '../effects/ParticleSystem.js';
import { SoftSmokeSystem } from '../effects/SoftSmokeSystem.js';
import { SkidMarkSystem } from '../effects/SkidMarkSystem.js';
import { RibbonTrail } from '../effects/RibbonTrail.js';
import { ArenaIndicators } from '../effects/ArenaIndicators.js';
import { AudioManager } from '../audio/AudioManager.js';
import {
  buildArenaGeometry,
  getGoalSensorSpecs,
  getBoostPadSpecs,
} from '../physics/ArenaGeometry.js';
import { PhysicsWorld } from '../physics/PhysicsWorld.js';
import { PHYSICS_CONFIG } from '../physics/PhysicsConfig.js';
import { Ball } from '../gameplay/Ball.js';
import { Match } from '../gameplay/Match.js';
import { Car } from '../vehicles/Car.js';
import { disposeSharedCarAssets } from '../vehicles/CarModel.js';
import { CarController } from '../vehicles/CarController.js';
import { BotAI } from '../vehicles/BotAI.js';
import { InputManager } from '../input/InputManager.js';
import { ArenaVFX } from '../vfx/ArenaVFX.js';
import { HUD } from '../ui/HUD.js';

const CAMERA_MODES = ['chase', 'overview', 'orbit'];

/**
 * Central TurboBall application orchestrator (v0.6.0).
 * Complete 1v1 Rocket League-style match loop: kickoff countdown, 5:00 clock, golden-goal OT,
 * smart physics-driven BotAI opponent, 8-directional flips, ball drop indicator, ground contact
 * shadows, supersonic tire trails + speed lines, multi-layer goal blast with car knockback,
 * soft tyre smoke, skid marks, exhaust plumes, camera FOV/shake, and procedural audio.
 */
export class Game {
  constructor(container) {
    if (!container) throw new Error('Game requires a valid mount container element.');

    this.container = container;
    this.initialized = false;
    this.disposed = false;

    this.quality = getQualityPreset(CONFIG.renderer.defaultQuality);
    this.input = null;
    this.hud = null;
    this.renderer = null;
    this.sceneManager = null;
    this.camera = null;
    this.chaseCamera = null;
    this.resizeManager = null;
    this.stadium = null;
    this.lighting = null;
    this.arenaVfx = null;
    this.goalEffects = null;
    this.particles = null;
    this.smoke = null;
    this.skids = null;
    this.indicators = null;
    this.ballTrail = null;
    this.carTrail = null;
    this.botTrail = null;
    this.supersonicTrailL = null;
    this.supersonicTrailR = null;
    this.audio = null;
    this.physics = null;
    this.ball = null;
    this.playerCar = null;
    this.opponentCar = null;
    this.playerController = null;
    this.botController = null;
    this.botAI = null;
    this.match = null;
    this.loop = null;

    this._unsubscribers = [];
    this._arenaData = null;
    this._arenaTriangleCount = 0;
    this._goalSensorSpecs = [];
    this._boostPadSpecs = [];
    this._cameraMode = CONFIG.camera.initialMode;
    this._lastGoalEnd = -1;
    this._prevBallSpeed = 0;
    this._calloutTimer = 0;
    this._skidEmitTimer = 0;
    this._smokeEmitTimer = 0;
    this._powerShotActive = false;
    this._wasSupersonic = false;
    this._trailFast = false;
    this._aberration = 0;
    this._elapsed = 0;
    this._botControls = {};

    this._rearVec = new THREE.Vector3();
    this._wheelLVec = new THREE.Vector3();
    this._wheelRVec = new THREE.Vector3();
    this._fwdVec = new THREE.Vector3();
    this._tmpVec = new THREE.Vector3();

    this._fpsFrameAccumulator = 0;
    this._fpsTimeAccumulator = 0;
    this._currentFps = 0;
    this._hudElapsed = 0;

    this._handleVisibilityChange = this._handleVisibilityChange.bind(this);
  }

  async init() {
    if (this.disposed) throw new Error('Cannot initialize a disposed Game instance.');
    if (this.initialized) return;

    try {
      this.input = new InputManager({ bindings: CONFIG.input.bindings });
      this.hud = new HUD(this.container, {
        onPlay: (opts) => this.startMatch(opts),
        onResume: () => this.setPaused(false),
        onRestart: () => this.resetMatch(),
        onMainMenu: () => this.returnToMainMenu(),
        onTogglePause: () => this.togglePause(),
        onToggleMute: () => this._toggleMute(),
        onCycleQuality: () => this.cycleQuality(),
      });
      this.hud.setStatus('Building Glacial Dome...');
      this.audio = new AudioManager();

      this.renderer = new Renderer(this.container, CONFIG.renderer, this.quality);
      this.sceneManager = new SceneManager(CONFIG.scene);
      this.camera = new Camera({
        ...CONFIG.camera,
        initialPosition: CONFIG.camera.overviewPosition,
        initialTarget: CONFIG.camera.overviewTarget,
      });
      this.camera.attachOrbitControls(this.renderer.domElement);
      this.chaseCamera = new GameCamera(this.camera.getCamera(), CONFIG.camera);
      this.chaseCamera.attachMouseLook(this.renderer.domElement);
      this.renderer.attachPostProcessing(
        this.sceneManager.scene,
        this.camera.getCamera(),
        this.quality,
      );

      this.resizeManager = new ResizeManager(this.container, {
        maxPixelRatio: CONFIG.renderer.maxPixelRatio,
      });
      this._unsubscribers.push(
        this.resizeManager.subscribe((size) => {
          this.renderer.setSize(size);
          this.camera.resize(size);
        }),
      );

      this._arenaData = buildArenaGeometry(PHYSICS_CONFIG.arena);
      this._goalSensorSpecs = getGoalSensorSpecs(PHYSICS_CONFIG.arena, PHYSICS_CONFIG.ball.radius);
      this._boostPadSpecs = getBoostPadSpecs(PHYSICS_CONFIG.arena, PHYSICS_CONFIG.boostPads);

      this.stadium = new Stadium(
        { ...CONFIG.stadium, quality: { ...CONFIG.stadium.quality, anisotropy: this.quality.anisotropy } },
        this._arenaData,
        this._boostPadSpecs,
      );
      this.sceneManager.add(this.stadium.group, 'environment');

      this.stadium.setQuality(this.quality.id);

      this.lighting = new Lighting(this.stadium.floodlightAnchors, CONFIG.stadium, {
        renderer: this.renderer.instance,
        scene: this.sceneManager.scene,
        shadowMapSize: this.quality.shadowMapSize,
      });
      this.sceneManager.add(this.lighting.group, 'lighting');

      this.arenaVfx = new ArenaVFX(PHYSICS_CONFIG.arena, this.stadium.floodlightAnchors);
      this.sceneManager.add(this.arenaVfx.group, 'gameplay');

      this.goalEffects = new GoalEffects(CONFIG.stadium);
      this.sceneManager.add(this.goalEffects.group, 'gameplay');

      this.particles = new ParticleSystem();
      this.sceneManager.add(this.particles.group, 'gameplay');

      this.smoke = new SoftSmokeSystem();
      this.sceneManager.add(this.smoke.group, 'gameplay');

      this.skids = new SkidMarkSystem();
      this.sceneManager.add(this.skids.group, 'gameplay');

      this.indicators = new ArenaIndicators(PHYSICS_CONFIG.ball.radius);
      this.sceneManager.add(this.indicators.group, 'gameplay');

      this.ballTrail = new RibbonTrail({
        maxPoints: 26,
        baseWidth: 2.5,
        color: '#ffb238',
        maxOpacity: 0.5,
        name: 'ball-speed-trail',
      });
      this.sceneManager.add(this.ballTrail.mesh, 'gameplay');

      this.carTrail = new RibbonTrail({
        maxPoints: 18,
        baseWidth: 1.05,
        color: '#4eb2ff',
        maxOpacity: 0.44,
        name: 'car-boost-trail',
      });
      this.sceneManager.add(this.carTrail.mesh, 'gameplay');

      this.botTrail = new RibbonTrail({
        maxPoints: 16,
        baseWidth: 1.0,
        color: '#ff7d3b',
        maxOpacity: 0.42,
        name: 'bot-boost-trail',
      });
      this.sceneManager.add(this.botTrail.mesh, 'gameplay');

      // Twin violet-cyan supersonic rear-tire trails
      this.supersonicTrailL = new RibbonTrail({
        maxPoints: 18,
        baseWidth: 0.34,
        color: '#b8dfff',
        maxOpacity: 0.65,
        name: 'supersonic-trail-l',
      });
      this.supersonicTrailR = new RibbonTrail({
        maxPoints: 18,
        baseWidth: 0.34,
        color: '#b8dfff',
        maxOpacity: 0.65,
        name: 'supersonic-trail-r',
      });
      this.sceneManager.add(this.supersonicTrailL.mesh, 'gameplay');
      this.sceneManager.add(this.supersonicTrailR.mesh, 'gameplay');

      this.hud.setStatus('Initializing Rapier physics...');
      this.physics = new PhysicsWorld(PHYSICS_CONFIG);
      await this.physics.init();

      if (this.disposed) {
        this.dispose();
        return;
      }

      const arenaPhysics = this.physics.createArenaTrimesh(
        this._arenaData.collider,
        PHYSICS_CONFIG.arena,
      );
      this._arenaTriangleCount = arenaPhysics.triangleCount;

      this.ball = new Ball(this.physics, PHYSICS_CONFIG.ball, {
        anisotropy: this.quality.anisotropy,
      });
      this.sceneManager.add(this.ball.mesh, 'gameplay');

      this.playerCar = await Car.create(this.physics, PHYSICS_CONFIG.vehicle, {
        id: 'car-blue',
        team: 'blue',
        gltfUrl: CONFIG.vehicleAssets.playerModelUrl,
        targetLength: CONFIG.vehicleAssets.targetLength,
        color: CONFIG.vehicleAssets.playerPaint,
        accentColor: CONFIG.vehicleAssets.playerAccent,
        spawn: PHYSICS_CONFIG.spawns.teamA,
      });
      this.sceneManager.add(this.playerCar.mesh, 'gameplay');

      this.opponentCar = await Car.create(this.physics, PHYSICS_CONFIG.vehicle, {
        id: 'car-orange',
        team: 'orange',
        gltfUrl: CONFIG.vehicleAssets.playerModelUrl,
        targetLength: CONFIG.vehicleAssets.targetLength,
        color: CONFIG.vehicleAssets.opponentPaint,
        accentColor: CONFIG.vehicleAssets.opponentAccent,
        spawn: PHYSICS_CONFIG.spawns.teamB,
      });
      this.sceneManager.add(this.opponentCar.mesh, 'gameplay');

      this.playerController = new CarController(
        this.playerCar,
        this.physics,
        PHYSICS_CONFIG.vehicle,
      );
      this.botController = new CarController(
        this.opponentCar,
        this.physics,
        PHYSICS_CONFIG.vehicle,
      );
      this.botAI = new BotAI(this.opponentCar, this.botController, PHYSICS_CONFIG.arena, {
        difficulty: 'pro',
        boostPadSpecs: this._boostPadSpecs,
      });

      this.match = new Match(
        this.physics,
        this._goalSensorSpecs,
        this._boostPadSpecs,
        {
          durationSeconds: 180,
          startInLobby: true,
          kickoffCountdownSeconds: PHYSICS_CONFIG.match.kickoffCountdownSeconds,
          goalResetDelay: PHYSICS_CONFIG.match.goalResetDelay,
          onGoalScored: (event) => this._handleGoalScored(event),
          onBoostPadStateChange: (padId, active) => this.stadium?.setBoostPadActive(padId, active),
          onBoostCollected: ({ pad, vehicleId, amount }) => this._handleBoostCollected(pad, vehicleId, amount),
          onKickoffReset: () => this._resetEntitiesToKickoff(),
          onCountdownTick: (val) => this._handleCountdownTick(val),
          onMatchEnd: (res) => this._handleMatchEnd(res),
        },
      );

      this.setCameraMode(CONFIG.camera.initialMode);
      this.hud.setScreen('lobby');

      this._slowMoTimer = 0;
      this._shotCooldown = 0;
      this._saveCooldown = 0;
      this._lastBallTouchTeam = null;
      this._prevBallVelZ = 0;
      this._lobbyAngle = 0.65;

      this.loop = new GameLoop({
        fixedTimeStep: PHYSICS_CONFIG.fixedTimeStep,
        maxSubSteps: PHYSICS_CONFIG.maxSubSteps,
        maxFrameDelta: PHYSICS_CONFIG.maxFrameDelta,
        onFixedUpdate: (fixedDt) => this._fixedUpdate(fixedDt),
        onUpdate: (dt) => this._update(dt),
        onRender: (alpha) => this._render(alpha),
      });

      document.addEventListener('visibilitychange', this._handleVisibilityChange);

      this.initialized = true;
      this.hud.setStatus('1v1 vs Bot');
      this._render(1);
      this._pushHudUpdate();
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  start() {
    if (!this.initialized || this.disposed) throw new Error('Game must be initialized before calling start().');
    this.loop.start();
  }

  stop() {
    this.loop?.stop();
  }

  startMatch({ difficulty = 'pro', durationSeconds = 180 } = {}) {
    if (!this.match) return;
    this.audio?.unlock?.();
    this.botAI?.setDifficulty(difficulty);
    this.botAI?.reset();
    this.match.startMatch(durationSeconds);
    this.stadium?.updateScoreboard(0, 0);
    this.hud?.setScreen('playing');
    this.hud?.setStatus(`1v1 vs ${this.botAI?.difficulty.label ?? 'Pro'} Bot`);
    this.setCameraMode('chase');
    this._slowMoTimer = 0;
    this.loop?.setTimeScale(1.0);
    this._showCallout('3', 'amber', 0.95);
    this.audio?.playCountdownBeep(false);
    this._pushHudUpdate();
  }

  setPaused(paused) {
    if (!this.match || this.match.inLobby || this.match.matchEnded) return;
    this.match.setPaused(paused);
    this.loop?.setTimeScale(paused ? 0 : (this._slowMoTimer > 0 ? 0.38 : 1.0));
    this.hud?.setScreen(paused ? 'paused' : 'playing');
    this.chaseCamera?.setMouseLookEnabled(!paused && this._cameraMode === 'chase');
    this._pushHudUpdate();
  }

  togglePause() {
    if (!this.match || this.match.inLobby || this.match.matchEnded) return;
    this.setPaused(!this.match.paused);
  }

  returnToMainMenu() {
    if (!this.match) return;
    this.match.returnToLobby();
    this.botAI?.reset();
    this.stadium?.updateScoreboard(0, 0);
    this._slowMoTimer = 0;
    this.loop?.setTimeScale(1.0);
    this.hud?.setCallout('');
    this.hud?.setScreen('lobby');
    this._pushHudUpdate();
  }

  _toggleMute() {
    const muted = Boolean(this.audio?.toggleMute());
    this.hud?.setMuted(muted);
    this.hud?.setStatus(muted ? 'Audio Muted (M)' : `1v1 vs ${this.botAI?.difficulty.label ?? 'Pro'} Bot`);
  }

  resetMatch() {
    if (!this.match) return;
    this.audio?.unlock?.();
    this.botAI?.reset();
    this.match.restartFullMatch();
    this.stadium?.updateScoreboard(0, 0);
    this._slowMoTimer = 0;
    this.loop?.setTimeScale(1.0);
    this.hud?.setScreen('playing');
    this._showCallout('3', 'amber', 0.95);
    this.audio?.playCountdownBeep(false);
    this._pushHudUpdate();
  }

  cycleQuality() {
    const idx = QUALITY_ORDER.indexOf(this.quality.id);
    this.quality = getQualityPreset(QUALITY_ORDER[(idx + 1) % QUALITY_ORDER.length]);
    this.renderer?.setQuality(this.quality);
    this.stadium?.setQuality?.(this.quality.id);
    if (this.lighting?.sunLight) {
      this.lighting.sunLight.shadow.mapSize.setScalar(this.quality.shadowMapSize);
      this.lighting.sunLight.shadow.map?.dispose();
      this.lighting.sunLight.shadow.map = null;
    }
    if (this.resizeManager && this.renderer) {
      this.renderer.setSize(this.resizeManager.size);
    }
    this._pushHudUpdate();
  }

  setCameraMode(mode) {
    if (!CAMERA_MODES.includes(mode)) return;
    this._cameraMode = mode;

    if (this.camera) {
      this.camera.setOrbitEnabled(mode === 'orbit');
      if (mode === 'overview') {
        this.camera.setPose(CONFIG.camera.overviewPosition, CONFIG.camera.overviewTarget);
      } else if (mode === 'orbit') {
        this.camera.setPose(CONFIG.camera.orbitPosition, CONFIG.camera.orbitTarget);
      }
    }

    if (this.chaseCamera) {
      this.chaseCamera.setMouseLookEnabled(mode === 'chase');
      this.chaseCamera.reset();
      if (mode === 'chase' && this.playerCar && this.ball) {
        this.chaseCamera.update(
          0.016,
          this.playerCar.mesh.position,
          this.playerCar.mesh.quaternion,
          this.ball.mesh.position,
          PHYSICS_CONFIG.arena,
        );
      }
    }
    this._pushHudUpdate();
  }

  cycleCameraMode() {
    const idx = CAMERA_MODES.indexOf(this._cameraMode);
    this.setCameraMode(CAMERA_MODES[(idx + 1) % CAMERA_MODES.length]);
  }

  toggleBallCam() {
    if (!this.chaseCamera) return;
    this.chaseCamera.setBallCam(!this.chaseCamera.ballCam);
    this._pushHudUpdate();
  }

  triggerGoalEffect(end) {
    if (!this.goalEffects) return;
    const targetEnd = end === 1 || end === -1 ? end : (this._lastGoalEnd *= -1);
    this._lastGoalEnd = targetEnd;
    this.goalEffects.trigger(targetEnd);
    this.chaseCamera?.addShake(1.05);

    const zGoal = targetEnd * (PHYSICS_CONFIG.arena.length * 0.5);
    const blastOrigin = { x: 0, y: 3.5, z: zGoal - targetEnd * 1.2 };
    this.particles?.burst(blastOrigin, {
      count: Math.round(64 * this.quality.particleScale),
      speed: 24,
      color: targetEnd > 0 ? '#ff7d3b' : '#4eb2ff',
      life: 1.05,
      startScale: 1.15,
      gravity: -10,
    });

    // Rocket League-style radial goal blast knockback on nearby cars!
    for (const car of [this.playerCar, this.opponentCar]) {
      if (!car) continue;
      const p = car.currState.position;
      const dx = p.x - blastOrigin.x;
      const dy = p.y - blastOrigin.y + 1.8;
      const dz = p.z - blastOrigin.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < PHYSICS_CONFIG.match.goalBlastRadius && dist > 0.1) {
        const falloff = 1 - dist / PHYSICS_CONFIG.match.goalBlastRadius;
        const mass = car.rigidBody.mass();
        const impulse = PHYSICS_CONFIG.match.goalBlastForce * falloff * mass;
        car.rigidBody.applyImpulse(
          { x: (dx / dist) * impulse, y: (Math.abs(dy) / dist + 0.55) * impulse, z: (dz / dist) * impulse },
          true,
        );
      }
    }

    this.arenaVfx?.goal(targetEnd);
    for (const color of ['#ffffff', '#ffd23f', '#ff4fa3', '#45e0ff']) {
      this.particles?.burst(blastOrigin, {
        count: Math.round(24 * this.quality.particleScale),
        speed: 18,
        color,
        life: 1.6,
        startScale: 0.5,
        gravity: -9,
      });
    }
    this.audio?.playGoalHorn();
  }

  getDebugState() {
    if (!this.initialized || !this.ball || !this.playerCar) return null;
    return {
      running: this.loop?.isRunning ?? false,
      frameCount: this.loop?.frameCount ?? 0,
      fixedStepCount: this.physics?.stepCount ?? 0,
      fps: this._currentFps,
      quality: this.quality.id,
      drawCalls: this.renderer?.instance.info.render.calls ?? 0,
      cameraMode: this._cameraMode,
      ballCam: this.chaseCamera?.ballCam ?? true,
      match: this.match?.getDebugSummary() ?? null,
      ball: { position: { ...this.ball.currState.position }, speed: this.ball.currState.speed },
      playerCar: {
        assetSource: this.playerCar.assetSource,
        state: this.playerController?.state ?? 'grounded',
        supersonic: this.playerCar.currState.speed >= PHYSICS_CONFIG.vehicle.supersonicSpeed,
        dodgeAvailable: this.playerController?.dodgeAvailable ?? true,
        flipCount: this.playerController?.lastFlipCount ?? 0,
        position: { ...this.playerCar.currState.position },
        speed: this.playerCar.currState.speed,
        boost: Math.round(this.playerCar.boost),
        grounded: this.playerCar.grounded,
      },
      botCar: {
        position: { ...this.opponentCar.currState.position },
        speed: this.opponentCar.currState.speed,
        boost: Math.round(this.opponentCar.boost),
        state: this.botController?.state ?? 'grounded',
      },
    };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.initialized = false;

    document.removeEventListener('visibilitychange', this._handleVisibilityChange);
    for (const unsubscribe of this._unsubscribers) unsubscribe();
    this._unsubscribers.length = 0;

    this.loop?.dispose(); this.loop = null;
    this.resizeManager?.dispose(); this.resizeManager = null;
    this.input?.dispose(); this.input = null;
    this.audio?.dispose(); this.audio = null;
    this.playerCar?.dispose(); this.playerCar = null;
    this.opponentCar?.dispose(); this.opponentCar = null;
    disposeSharedCarAssets();
    this.ball?.dispose(); this.ball = null;
    this.particles?.dispose(); this.particles = null;
    this.smoke?.dispose(); this.smoke = null;
    this.skids?.dispose(); this.skids = null;
    this.indicators?.dispose(); this.indicators = null;
    this.ballTrail?.dispose(); this.ballTrail = null;
    this.carTrail?.dispose(); this.carTrail = null;
    this.botTrail?.dispose(); this.botTrail = null;
    this.supersonicTrailL?.dispose(); this.supersonicTrailL = null;
    this.supersonicTrailR?.dispose(); this.supersonicTrailR = null;
    this.arenaVfx?.dispose(); this.arenaVfx = null;
    this.goalEffects?.dispose(); this.goalEffects = null;
    this.stadium?.dispose(); this.stadium = null;
    this.lighting?.dispose(); this.lighting = null;
    this.chaseCamera?.dispose(); this.chaseCamera = null;
    this.playerController = null;
    this.botController = null;
    this.botAI = null;
    this.match = null;
    this.camera?.dispose(); this.camera = null;
    this.sceneManager?.dispose(); this.sceneManager = null;
    this.renderer?.dispose(); this.renderer = null;
    this.physics?.dispose(); this.physics = null;
    this.hud?.dispose(); this.hud = null;
  }

  _showCallout(text, accent = 'amber', duration = 1.1, sub = '') {
    this.hud?.setCallout(text, accent, sub);
    this._calloutTimer = duration;
  }

  _handleCountdownTick(val) {
    if (val === -1) {
      this._showCallout('OVERTIME!', 'amber', 1.6, 'GOLDEN GOAL');
      this.audio?.playGoalHorn();
    } else if (val > 0) {
      this._showCallout(String(val), 'amber', 0.9);
      this.audio?.playCountdownBeep(false);
    } else {
      this._showCallout('GO!', 'blue', 0.85);
      this.audio?.playCountdownBeep(true);
    }
  }

  _handleMatchEnd({ winner, scores, stats }) {
    this._slowMoTimer = 0;
    this.loop?.setTimeScale(1.0);
    this.hud?.setCallout('');
    this.hud?.showMatchEnd({
      winner,
      scores,
      stats: stats ?? this.match?.getStatsSnapshot(),
    });
    this.hud?.setStatus('Match Over');
    this.audio?.playGoalHorn();
  }

  _handleGoalScored(event) {
    this.triggerGoalEffect(event.end);
    this.stadium?.updateScoreboard(event.scores.blue, event.scores.orange);
    this._slowMoTimer = 1.25;
    this.loop?.setTimeScale(0.38);
    const spdLabel = event.speedKmh > 0 ? `${event.speedKmh} KM/H` : '';
    this._showCallout(
      event.scoringTeam === 'blue' ? 'BLUE SCORES!' : 'ORANGE SCORES!',
      event.scoringTeam,
      CONFIG.match.goalResetDelay,
      spdLabel,
    );
    this.hud?.pushFeedEvent(
      `${event.scoringTeam.toUpperCase()} GOAL! ${spdLabel}`,
      event.scoringTeam,
    );
    this._pushHudUpdate();
  }

  _handleBoostCollected(pad, vehicleId, amount) {
    const car =
      vehicleId === this.playerCar?.id
        ? this.playerCar
        : vehicleId === this.opponentCar?.id
          ? this.opponentCar
          : null;
    if (!car) return false;
    const consumed = car.addBoost(amount);
    if (consumed) {
      if (car === this.playerCar) this.audio?.playBoostPickup(pad.type === 'large');
      this.particles?.burst(
        { x: pad.position.x, y: 0.7, z: pad.position.z },
        { count: 12, speed: 6.5, color: '#ffc94d', life: 0.35, startScale: 0.48, gravity: 2 },
      );
    }
    return consumed;
  }

  _handlePhysicsContact({ entity1, entity2 }) {
    if (!entity1 || !entity2) return;
    const isBallCar =
      (entity1.type === 'ball' && entity2.type === 'vehicle') ||
      (entity2.type === 'ball' && entity1.type === 'vehicle');
    if (!isBallCar) return;

    const carId = entity1.type === 'vehicle' ? entity1.id : entity2.id;
    const isPlayerHit = carId === this.playerCar?.id;
    const hitTeam = isPlayerHit ? 'blue' : 'orange';
    const ctrl = isPlayerHit ? this.playerController : this.botController;
    const isDodgeHit = Boolean(ctrl?.isDodgeHitActive);

    const ballPos = this.ball?.currState.position;
    const ballVel = this.ball?.currState.linearVelocity;
    const ballSpeed = this.ball?.currState.speed ?? 0;
    const strength = Math.min(1.0, Math.max(0.25, ballSpeed / 30));

    // Real physics Save & Shot On Goal stat detection
    if (ballPos && ballVel && !this.match?.goalLocked && !this.match?.inLobby) {
      const ownGoalZ = hitTeam === 'blue' ? PHYSICS_CONFIG.arena.length * 0.5 : -PHYSICS_CONFIG.arena.length * 0.5;
      const wasHeadingOwnGoal = hitTeam === 'blue' ? this._prevBallVelZ > 6 : this._prevBallVelZ < -6;
      const nearOwnGoal = Math.abs(ballPos.z - ownGoalZ) < 22;
      if (wasHeadingOwnGoal && nearOwnGoal && this._saveCooldown <= 0) {
        this._saveCooldown = 2.6;
        this.match.recordSave(hitTeam);
        this.hud?.pushFeedEvent(`${hitTeam.toUpperCase()}: SAVE! +50`, hitTeam);
      } else {
        const enemyGoalDir = hitTeam === 'blue' ? -1 : 1;
        const speedTowardEnemy = ballVel.z * enemyGoalDir;
        if (speedTowardEnemy > 13.5 && this._shotCooldown <= 0) {
          const distZ = Math.abs((enemyGoalDir * PHYSICS_CONFIG.arena.length * 0.5) - ballPos.z);
          const timeToGoal = distZ / Math.max(1, speedTowardEnemy);
          const projX = ballPos.x + ballVel.x * timeToGoal;
          if (Math.abs(projX) < 11.5) {
            this._shotCooldown = 2.8;
            this.match.recordShot(hitTeam);
            this.hud?.pushFeedEvent(`${hitTeam.toUpperCase()}: SHOT ON GOAL`, hitTeam);
          }
        }
      }
    }
    this._lastBallTouchTeam = hitTeam;

    this.ball?.triggerImpactFlash(isDodgeHit ? 1.45 : strength);
    if (isDodgeHit || strength > 0.75) this.loop?.hitStop(0.04);
    if (isPlayerHit || isDodgeHit) {
      this.chaseCamera?.addShake(isDodgeHit ? 0.85 : strength * 0.42);
    }
    this.audio?.playImpact(isDodgeHit ? 1.0 : strength);

    if (this.ball) {
      this.particles?.burst(this.ball.currState.position, {
        count: Math.round((isDodgeHit ? 30 : 12) * this.quality.particleScale),
        speed: isDodgeHit ? 19 : 9 + strength * 6,
        color: isDodgeHit ? (isPlayerHit ? '#4eb2ff' : '#ff8c42') : '#ffe08a',
        life: isDodgeHit ? 0.45 : 0.32,
        startScale: isDodgeHit ? 0.74 : 0.45,
        gravity: -5,
      });
    }

    if (isDodgeHit) {
      this._powerShotActive = true;
      this.ballTrail?.setColor(isPlayerHit ? '#4eb2ff' : '#ff8c42');
      if (isPlayerHit) this._showCallout('POWER SHOT!', 'blue', 0.9);
    } else if (this._powerShotActive) {
      this._powerShotActive = false;
      this.ballTrail?.setColor('#ffb238');
    }
  }

  _resetEntitiesToKickoff() {
    this.ball?.reset(PHYSICS_CONFIG.spawns.ball);
    this.playerCar?.reset(PHYSICS_CONFIG.spawns.teamA, true);
    this.opponentCar?.reset(PHYSICS_CONFIG.spawns.teamB, true);
    this.playerController?.reset();
    this.botController?.reset();
    this.ballTrail?.clear();
    this.carTrail?.clear();
    this.botTrail?.clear();
    this.supersonicTrailL?.clear();
    this.supersonicTrailR?.clear();
    this.skids?.clear();
    this._prevBallSpeed = 0;
    this._prevBallVelZ = 0;
    this._lastBallTouchTeam = null;
    this._slowMoTimer = 0;
    this.loop?.setTimeScale(1.0);
    this._powerShotActive = false;
    this._wasSupersonic = false;
    this._trailFast = false;
    this._aberration = 0;
    this.carTrail?.setColor('#4eb2ff');
    this.renderer?.postProcessing?.setAberration(0);
    this.botAI?.reset();
    this.chaseCamera?.reset();
    if (!this.match?.inLobby && !this.match?.matchEnded) {
      this._showCallout('3', 'amber', 0.9);
    }
  }

  _fixedUpdate(fixedDt) {
    if (this.match.inLobby || this.match.paused) return;

    const locked = this.match.isKickoffLocked || this.match.goalLocked;
    const playerControls = locked ? {} : this.input.getSnapshot();
    this._botControls = locked
      ? {}
      : this.botAI.getControls(fixedDt, this.ball.currState, {
        kickoffActive: locked,
        activeBoostPads: this.match.getActiveBoostPadIds(),
      });

    this.ball.capturePrevState();
    this.playerCar.capturePrevState();
    this.opponentCar.capturePrevState();

    this.playerController.fixedUpdate(fixedDt, playerControls);
    this.botController.fixedUpdate(fixedDt, this._botControls);
    this.physics.step();

    this.ball.captureCurrState();
    this.playerCar.captureCurrState();
    this.opponentCar.captureCurrState();

    if (this.playerCar.justJumped) {
      this.audio?.playJump();
      this.smoke?.emit({
        x: this.playerCar.currState.position.x,
        y: Math.max(0.25, this.playerCar.currState.position.y - 0.35),
        z: this.playerCar.currState.position.z,
        startSize: 1.4, endSize: 3.6, life: 0.45, maxAlpha: 0.38, color: '#d8f0fc',
      });
    }
    if (this.playerCar.justFlipped) {
      this.chaseCamera?.addShake(0.32);
      this.audio?.playJump();
      this.particles?.burst(this.playerCar.currState.position, {
        count: Math.round(14 * this.quality.particleScale),
        speed: 8, color: '#4eb2ff', life: 0.32, startScale: 0.55, gravity: 0,
      });
    }
    if (this.playerCar.justLanded && this.playerCar.landingSpeed > 3.0) {
      this.audio?.playImpact(Math.min(0.6, this.playerCar.landingSpeed / 22));
      this.chaseCamera?.addShake(Math.min(0.38, this.playerCar.landingSpeed * 0.025));
      for (const c of this.playerCar.wheelContacts) {
        if (c) {
          this.smoke?.emit({
            x: c.x, y: c.y + 0.15, z: c.z,
            vx: (Math.random() - 0.5) * 3, vy: 1.1, vz: (Math.random() - 0.5) * 3,
            startSize: 1.15, endSize: 3.5, life: 0.55, maxAlpha: 0.42, color: '#d8f0fc',
          });
        }
      }
    }

    const ballSpeed = this.ball.currState.speed;
    if (Math.abs(ballSpeed - this._prevBallSpeed) > 7.5) {
      const strength = Math.min(1, Math.abs(ballSpeed - this._prevBallSpeed) / 28);
      this.ball.triggerImpactFlash(strength);
      this.audio?.playImpact(strength * 0.85);
      this.chaseCamera?.addShake(strength * 0.22);
      this.particles?.burst(this.ball.currState.position, {
        count: Math.round(8 * this.quality.particleScale),
        speed: 6 + strength * 6, color: '#ffe08a', life: 0.3, startScale: 0.42, gravity: -4,
      });
    }
    this._prevBallSpeed = ballSpeed;
    this._prevBallVelZ = this.ball.currState.linearVelocity.z;

    this.match.processSensorEvents(
      (contact) => this._handlePhysicsContact(contact),
      () => this.ball?.currState.speed ?? 0,
    );
    this.match.fixedUpdate(fixedDt);
  }

  _update(dt) {
    this._elapsed += dt;
    if (this._shotCooldown > 0) this._shotCooldown = Math.max(0, this._shotCooldown - dt);
    if (this._saveCooldown > 0) this._saveCooldown = Math.max(0, this._saveCooldown - dt);

    // Smoothly ramp out of slow-motion goal celebration back to real-time 1.0x
    if (!this.match?.paused && this._slowMoTimer > 0) {
      this._slowMoTimer -= dt;
      if (this._slowMoTimer <= 0) {
        this._slowMoTimer = 0;
        this.loop?.setTimeScale(1.0);
      }
    }

    if (this.input.wasActionJustPressed('quickPlay') && this.match?.inLobby) {
      this.startMatch(this.hud.selectedSettings);
    }
    if (this.input.wasActionJustPressed('pause')) this.togglePause();
    if (this.input.wasActionJustPressed('toggleDiag')) this.hud?.toggleDiagnostics();
    if (!this.match?.isKickoffLocked && this.input.wasActionJustPressed('jump')) {
      this.playerController?.queueJumpPress();
    }
    if (this.input.wasActionJustPressed('resetMatch') && !this.match?.inLobby) this.resetMatch();
    if (this.input.wasActionJustPressed('toggleCamera')) this.cycleCameraMode();
    if (this.input.wasActionJustPressed('toggleBallCam')) this.toggleBallCam();
    if (this.input.wasActionJustPressed('triggerGoalEffect') && !this.match?.inLobby) this.triggerGoalEffect();
    if (this.input.wasActionJustPressed('cycleQuality')) this.cycleQuality();
    if (this.input.wasActionJustPressed('toggleMute')) this._toggleMute();
    if (this.input.wasActionJustPressed('kickBallTest') && !this.match?.inLobby) {
      this.ball?.applyTestKick({ x: 0, y: 7, z: -32 });
      this.audio?.playImpact(0.85);
      this.chaseCamera?.addShake(0.28);
    }
    this.input.clearTransitions();

    if (this._calloutTimer > 0 && !this.match?.matchEnded) {
      this._calloutTimer -= dt;
      if (this._calloutTimer <= 0) this.hud?.setCallout('');
    }

    // Soft rear-wheel tyre smoke & skid marks for BOTH cars during drift slip
    const car = this.playerCar;
    if (car && car.grounded) {
      const slip = car.lateralSlip;
      const drifting = slip > 3.6 || (car.isHandbraking && car.currState.speed > 4.5);
      if (drifting) {
        this._smokeEmitTimer += dt;
        this._skidEmitTimer += dt;
        if (this._smokeEmitTimer >= (slip > 10 ? 0.025 : 0.048)) {
          this._smokeEmitTimer = 0;
          for (let i = slip > 12 ? 0 : 2; i < 4; i++) {
            const c = car.wheelContacts[i];
            if (!c) continue;
            this.smoke?.emit({
              x: c.x + (Math.random() - 0.5) * 0.25, y: c.y + 0.16, z: c.z + (Math.random() - 0.5) * 0.25,
              vx: (Math.random() - 0.5) * 1.4, vy: 0.7 + Math.random() * 0.6, vz: (Math.random() - 0.5) * 1.4,
              startSize: 0.95, endSize: 3.4 + Math.min(1.6, slip * 0.08),
              life: 0.75 + Math.random() * 0.35, maxAlpha: Math.min(0.48, 0.22 + slip * 0.015),
              color: Math.random() > 0.35 ? '#e4f6ff' : '#a8dbf2',
            });
          }
        }
        if (this._skidEmitTimer >= 0.032) {
          this._skidEmitTimer = 0;
          this._fwdVec.set(0, 0, 1).applyQuaternion(car.mesh.quaternion);
          for (let i = 2; i < 4; i++) {
            if (car.wheelContacts[i]) this.skids?.stamp(car.wheelContacts[i], this._fwdVec);
          }
        }
      }
    }

    // Boost exhaust embers for both cars
    for (const cEntity of [this.playerCar, this.opponentCar]) {
      if (cEntity?.isBoosting && Math.random() < this.quality.particleScale) {
        for (const ep of cEntity.exhaustPositions) {
          this._rearVec.copy(ep).applyQuaternion(cEntity.mesh.quaternion).add(cEntity.mesh.position);
          this.particles?.emit({
            x: this._rearVec.x + (Math.random() - 0.5) * 0.16,
            y: this._rearVec.y + (Math.random() - 0.5) * 0.1,
            z: this._rearVec.z + (Math.random() - 0.5) * 0.16,
            vx: (Math.random() - 0.5) * 2.2, vy: (Math.random() - 0.5) * 1.2, vz: (Math.random() - 0.5) * 2.2,
            color: Math.random() > 0.35 ? '#ff9d24' : '#ffe899',
            life: 0.22, startScale: 0.45, endScale: 0.04,
          });
        }
      }
    }

    // Supersonic detection (rear tire ribbon trails + radial speed lines + boom burst!)
    const camPos = this.camera.getCamera().position;
    if (car) {
      const cSpeed = car.currState.speed;
      const isSupersonic = cSpeed >= PHYSICS_CONFIG.vehicle.supersonicSpeed;
      if (isSupersonic && !this._wasSupersonic) {
        this.chaseCamera?.addShake(0.28);
        this.particles?.burst(car.mesh.position, { count: 16, speed: 12, color: '#cfe8ff', life: 0.3, startScale: 0.5 });
      }
      this._wasSupersonic = isSupersonic;
      this.hud?.setSupersonicIntensity(
        isSupersonic ? 0.92 : cSpeed > 28 ? ((cSpeed - 28) / 11) * 0.48 : 0,
      );

      this._tmpVec.set(0, 0.05, -2.3).applyQuaternion(car.mesh.quaternion).add(car.mesh.position);
      this.carTrail?.update(this._tmpVec, camPos, {
        active: car.isBoosting || this.playerController?.state === 'dodging' || isSupersonic,
        widthScale: isSupersonic ? 1.3 : 1.0,
        opacityScale: car.isBoosting || isSupersonic ? 0.95 : 0.5,
      });

      this._wheelLVec.set(-0.96, -0.35, -1.4).applyQuaternion(car.mesh.quaternion).add(car.mesh.position);
      this._wheelRVec.set(0.96, -0.35, -1.4).applyQuaternion(car.mesh.quaternion).add(car.mesh.position);
      this.supersonicTrailL?.update(this._wheelLVec, camPos, { active: isSupersonic });
      this.supersonicTrailR?.update(this._wheelRVec, camPos, { active: isSupersonic });
    }

    if (this.opponentCar && this.botTrail) {
      this._tmpVec.set(0, 0.05, -2.3).applyQuaternion(this.opponentCar.mesh.quaternion).add(this.opponentCar.mesh.position);
      this.botTrail.update(this._tmpVec, camPos, {
        active: this.opponentCar.isBoosting || this.botController?.state === 'dodging',
      });
    }

    if (this.ball && this.ballTrail) {
      const bSpeed = this.ball.currState.speed;
      const ratio = Math.min(1, Math.max(0, (bSpeed - 11.5) / 28));
      this.ballTrail.update(this.ball.mesh.position, camPos, {
        active: bSpeed > 11.5,
        widthScale: 0.65 + ratio * 0.72,
        opacityScale: 0.25 + ratio * 0.75,
      });
      if (bSpeed < 8 && this._powerShotActive) {
        this._powerShotActive = false;
        this.ballTrail.setColor('#ffb238');
      }
    }

    this.indicators?.update(this.ball.mesh.position, this.playerCar, this.opponentCar, dt, this._elapsed);

    this.audio?.updateVehicle({
      speed: car?.currState.speed ?? 0,
      isBoosting: car?.isBoosting ?? false,
      lateralSlip: car?.lateralSlip ?? 0,
      grounded: car?.grounded ?? false,
    });

    this.arenaVfx?.update(dt, this.ball.mesh, [this.playerCar.mesh, this.opponentCar.mesh]);
    if (car) {
      const { x, y, z } = car.mesh.position;
      const { width, length } = PHYSICS_CONFIG.arena;
      const speed = car.currState.speed;
      const nearWall = Math.abs(x) > width / 2 - 1.8 || Math.abs(z) > length / 2 - 1.8;
      if (nearWall && speed > 8 && Math.random() < 0.6 * this.quality.particleScale) {
        this.particles?.burst({ x, y, z }, { count: 3, speed: 9, color: '#ffc45c', life: 0.3, startScale: 0.25, gravity: -16 });
      }
      // Crisp white-cyan shaved ice crystal spray during hard turns, drifts & slides
      if (car.grounded && (car.lateralSlip > 3.6 || (car.isHandbraking && speed > 5)) && Math.random() < 0.55 * this.quality.particleScale) {
        const crystalColor = Math.random() > 0.35 ? '#e4f7ff' : '#8ce2ff';
        for (let i = 2; i < 4; i++) {
          const c = car.wheelContacts[i];
          if (c) {
            this.particles?.burst(
              { x: c.x, y: c.y + 0.16, z: c.z },
              { count: 2, speed: 6 + Math.min(6, car.lateralSlip * 0.3), color: crystalColor, life: 0.42, startScale: 0.22, gravity: -14 },
            );
          }
        }
      }
      const fast = speed >= PHYSICS_CONFIG.vehicle.supersonicSpeed;
      if (fast !== this._trailFast) {
        this._trailFast = fast;
        this.carTrail?.setColor(fast ? '#c86bff' : '#4eb2ff');
      }
      this._aberration = THREE.MathUtils.damp(this._aberration ?? 0, fast ? 0.0022 : 0, 5, dt);
      this.renderer?.postProcessing?.setAberration(this._aberration);
    }

    this.stadium.update(dt);
    this.lighting.update(dt);
    this.goalEffects.update(dt);
    this.particles.update(dt);
    this.smoke.update(dt);
    this.skids.update(dt);

    if (this.match?.inLobby) {
      // Smooth cinematic orbiting showcase over the cracked glacial ice arena while in lobby
      this._lobbyAngle += dt * 0.14;
      const r = 46;
      const cam = this.camera.getCamera();
      cam.position.set(Math.sin(this._lobbyAngle) * r, 15.5 + Math.sin(this._lobbyAngle * 0.7) * 3.5, Math.cos(this._lobbyAngle) * r * 1.18);
      cam.up.set(0, 1, 0);
      cam.lookAt(0, 2.2, 0);
    } else if (this._cameraMode === 'chase' && this.chaseCamera && car) {
      this.chaseCamera.update(
        dt,
        car.mesh.position,
        car.mesh.quaternion,
        this.ball.mesh.position,
        PHYSICS_CONFIG.arena,
        {
          speed: car.currState.speed,
          isBoosting: car.isBoosting,
          isFlipping: this.playerController?.state === 'dodging' || this.playerController?.state === 'recovering',
          velocity: car.currState.linearVelocity,
        },
      );
    } else {
      this.camera.update(dt);
    }

    this._fpsFrameAccumulator += 1;
    this._fpsTimeAccumulator += dt;
    this._hudElapsed += dt;

    if (this._hudElapsed >= CONFIG.hud.updateIntervalSeconds) {
      if (this._fpsTimeAccumulator > 0) this._currentFps = this._fpsFrameAccumulator / this._fpsTimeAccumulator;
      this._fpsFrameAccumulator = 0;
      this._fpsTimeAccumulator = 0;
      this._hudElapsed = 0;
      this._pushHudUpdate();
    }
  }

  _render(alpha) {
    const controls = this.input && !this.match?.isKickoffLocked ? this.input.getSnapshot() : {};
    const visualDt = Math.min(0.05, PHYSICS_CONFIG.fixedTimeStep);

    this.ball?.syncVisual(alpha, visualDt);
    this.playerCar?.syncVisual(alpha, visualDt, controls);
    this.opponentCar?.syncVisual(alpha, visualDt, this._botControls);

    this.renderer.render(this.sceneManager.scene, this.camera.getCamera());
  }

  _pushHudUpdate() {
    if (!this.hud || !this.playerCar || !this.match) return;
    this.hud.update({
      fps: this._currentFps,
      scores: this.match.scores,
      clock: this.match.getFormattedClock(),
      overtime: this.match.overtime,
      boost: this.playerCar.boost,
      carSpeed: this.playerCar.currState.speed,
      carState: this.playerController?.state ?? 'grounded',
      dodgeReady: Boolean(this.playerController?.dodgeAvailable),
      qualityLabel: this.quality.label,
      drawCalls: this.renderer?.instance.info.render.calls ?? 0,
      cameraMode:
        this._cameraMode === 'chase'
          ? this.chaseCamera?.ballCam
            ? 'Chase (Ball)'
            : 'Chase (Car)'
          : this._cameraMode === 'overview'
            ? 'Overview'
            : 'Orbit',
    });
  }

  _handleVisibilityChange() {
    if (!document.hidden && this.loop) this.loop.resetTiming();
  }
}
