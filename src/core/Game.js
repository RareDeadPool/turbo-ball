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
import { InputManager } from '../input/InputManager.js';
import { HUD } from '../ui/HUD.js';

const CAMERA_MODES = ['chase', 'overview', 'orbit'];

/**
 * Central TurboBall application orchestrator.
 * Owns subsystem initialization, post-processing quality presets, the single shared Rapier
 * PhysicsWorld, fixed-timestep vehicle/ball/match updates, particles, audio, cameras, and disposal.
 */
export class Game {
  constructor(container) {
    if (!container) {
      throw new Error('Game requires a valid mount container element.');
    }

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
    this.goalEffects = null;
    this.particles = null;
    this.audio = null;
    this.physics = null;
    this.ball = null;
    this.playerCar = null;
    this.opponentCar = null;
    this.playerController = null;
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
    this._rearVec = new THREE.Vector3();

    this._fpsFrameAccumulator = 0;
    this._fpsTimeAccumulator = 0;
    this._currentFps = 0;
    this._hudElapsed = 0;

    this._handleVisibilityChange = this._handleVisibilityChange.bind(this);
  }

  async init() {
    if (this.disposed) {
      throw new Error('Cannot initialize a disposed Game instance.');
    }
    if (this.initialized) {
      return;
    }

    try {
      this.input = new InputManager({ bindings: CONFIG.input.bindings });
      this.hud = new HUD(this.container);
      this.hud.setStatus('Building Metro Dome...');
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

      // Stadium builds before Lighting so floodlightAnchors are available.
      this.stadium = new Stadium(
        { ...CONFIG.stadium, quality: { ...CONFIG.stadium.quality, anisotropy: this.quality.anisotropy } },
        this._arenaData,
        this._boostPadSpecs,
      );
      this.sceneManager.add(this.stadium.group, 'environment');

      this.lighting = new Lighting(this.stadium.floodlightAnchors, CONFIG.stadium, {
        renderer: this.renderer.instance,
        scene: this.sceneManager.scene,
      });
      this.sceneManager.add(this.lighting.group, 'lighting');

      this.goalEffects = new GoalEffects(CONFIG.stadium);
      this.sceneManager.add(this.goalEffects.group, 'gameplay');

      this.particles = new ParticleSystem();
      this.sceneManager.add(this.particles.group, 'gameplay');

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

      this.playerCar = new Car(this.physics, PHYSICS_CONFIG.vehicle, {
        id: 'car-blue',
        team: 'blue',
        color: '#1378e8',
        accentColor: '#4eb2ff',
        spawn: PHYSICS_CONFIG.spawns.teamA,
      });
      this.sceneManager.add(this.playerCar.mesh, 'gameplay');

      this.opponentCar = new Car(this.physics, PHYSICS_CONFIG.vehicle, {
        id: 'car-orange',
        team: 'orange',
        color: '#e86514',
        accentColor: '#ffa247',
        spawn: PHYSICS_CONFIG.spawns.teamB,
      });
      this.sceneManager.add(this.opponentCar.mesh, 'gameplay');

      this.playerController = new CarController(
        this.playerCar,
        this.physics,
        PHYSICS_CONFIG.vehicle,
      );

      this.match = new Match(
        this.physics,
        this._goalSensorSpecs,
        this._boostPadSpecs,
        {
          goalResetDelay: CONFIG.match.goalResetDelay,
          onGoalScored: (event) => this._handleGoalScored(event),
          onBoostPadStateChange: (padId, active) => this.stadium?.setBoostPadActive(padId, active),
          onBoostCollected: ({ pad, vehicleId, amount }) => this._handleBoostCollected(pad, vehicleId, amount),
          onKickoffReset: () => this._resetEntitiesToKickoff(),
        },
      );

      this.setCameraMode(CONFIG.camera.initialMode);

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
      this.hud.setStatus('Metro Dome Live');
      this._render(1);
      this._pushHudUpdate();
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  start() {
    if (!this.initialized || this.disposed) {
      throw new Error('Game must be initialized before calling start().');
    }
    this.loop.start();
  }

  stop() {
    if (this.loop) this.loop.stop();
  }

  resetMatch() {
    if (!this.match) return;
    this.match.resetKickoff();
    this._pushHudUpdate();
  }

  cycleQuality() {
    const idx = QUALITY_ORDER.indexOf(this.quality.id);
    const nextId = QUALITY_ORDER[(idx + 1) % QUALITY_ORDER.length];
    this.quality = getQualityPreset(nextId);
    this.renderer?.setQuality(this.quality);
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
    const zGoal = targetEnd * (PHYSICS_CONFIG.arena.length * 0.5);
    this.particles?.burst(
      { x: 0, y: 4.5, z: zGoal - targetEnd * 1.2 },
      {
        count: Math.round(46 * this.quality.particleScale),
        speed: 18,
        color: targetEnd > 0 ? '#ffa247' : '#4eb2ff',
        life: 0.95,
        startScale: 1.1,
        gravity: -10,
      },
    );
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
      bodyCount: this.physics?.bodyCount ?? 0,
      colliderCount: this.physics?.colliderCount ?? 0,
      arenaTriangles: this._arenaTriangleCount,
      cameraMode: this._cameraMode,
      ballCam: this.chaseCamera?.ballCam ?? true,
      match: this.match?.getDebugSummary() ?? null,
      ball: {
        position: { ...this.ball.currState.position },
        speed: this.ball.currState.speed,
      },
      playerCar: {
        position: { ...this.playerCar.currState.position },
        speed: this.playerCar.currState.speed,
        boost: Math.round(this.playerCar.boost),
        grounded: this.playerCar.grounded,
        lateralSlip: +this.playerCar.lateralSlip.toFixed(2),
        wheels: this.playerCar.wheelStates.map((w) => +w.toFixed(3)),
        surfaceNormal: { ...this.playerCar.surfaceNormal },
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
    this.goalEffects?.dispose(); this.goalEffects = null;
    this.stadium?.dispose(); this.stadium = null;
    this.lighting?.dispose(); this.lighting = null;
    this.chaseCamera = null;
    this.playerController = null;
    this.match = null;
    this.camera?.dispose(); this.camera = null;
    this.sceneManager?.dispose(); this.sceneManager = null;
    this.renderer?.dispose(); this.renderer = null;
    this.physics?.dispose(); this.physics = null;
    this.hud?.dispose(); this.hud = null;
  }

  _handleGoalScored(event) {
    this.triggerGoalEffect(event.end);
    this.stadium?.updateScoreboard(event.scores.blue, event.scores.orange);
    this.hud?.setStatus(event.scoringTeam === 'blue' ? 'GOAL — BLUE SCORES!' : 'GOAL — ORANGE SCORES!');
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
      this.audio?.playBoostPickup(pad.type === 'large');
      this.particles?.burst(
        { x: pad.position.x, y: 0.7, z: pad.position.z },
        { count: 12, speed: 6, color: '#ffc94d', life: 0.35, startScale: 0.5, gravity: 2 },
      );
    }
    return consumed;
  }

  _resetEntitiesToKickoff() {
    this.ball?.reset(PHYSICS_CONFIG.spawns.ball);
    this.playerCar?.reset(PHYSICS_CONFIG.spawns.teamA, true);
    this.opponentCar?.reset(PHYSICS_CONFIG.spawns.teamB, true);
    this._prevBallSpeed = 0;
    this.chaseCamera?.reset();
    this.hud?.setStatus('Metro Dome Live');
  }

  _fixedUpdate(fixedDt) {
    const controls = this.input.getSnapshot();

    this.ball.capturePrevState();
    this.playerCar.capturePrevState();
    this.opponentCar.capturePrevState();

    this.playerController.fixedUpdate(fixedDt, controls);
    this.physics.step();

    this.ball.captureCurrState();
    this.playerCar.captureCurrState();
    this.opponentCar.captureCurrState();

    // Detect sharp ball velocity changes for impact flash, sparks & audio thump
    const ballSpeed = this.ball.currState.speed;
    if (Math.abs(ballSpeed - this._prevBallSpeed) > 6.5) {
      const strength = Math.min(1, Math.abs(ballSpeed - this._prevBallSpeed) / 28);
      this.ball.triggerImpactFlash(strength);
      this.audio?.playImpact(strength);
      this.particles?.burst(this.ball.currState.position, {
        count: Math.round(10 * this.quality.particleScale),
        speed: 7 + strength * 8,
        color: '#ffe08a',
        life: 0.32,
        startScale: 0.45,
        gravity: -4,
      });
    }
    this._prevBallSpeed = ballSpeed;

    // Landing feedback
    if (this.playerCar.justLanded && this.playerCar.landingSpeed > 3.5) {
      this.audio?.playImpact(Math.min(0.6, this.playerCar.landingSpeed / 22));
      this.particles?.burst(this.playerCar.currState.position, {
        count: Math.round(8 * this.quality.particleScale),
        speed: 5,
        color: '#cbd2d9',
        life: 0.38,
        startScale: 0.6,
        gravity: 1,
      });
    }

    this.match.processSensorEvents();
    this.match.fixedUpdate(fixedDt);
  }

  _update(dt) {
    if (this.input.wasActionJustPressed('resetMatch')) this.resetMatch();
    if (this.input.wasActionJustPressed('toggleCamera')) this.cycleCameraMode();
    if (this.input.wasActionJustPressed('toggleBallCam')) this.toggleBallCam();
    if (this.input.wasActionJustPressed('triggerGoalEffect')) this.triggerGoalEffect();
    if (this.input.wasActionJustPressed('cycleQuality')) this.cycleQuality();
    if (this.input.wasActionJustPressed('toggleMute')) {
      const muted = this.audio?.toggleMute();
      this.hud?.setStatus(muted ? 'Audio Muted (M)' : 'Metro Dome Live');
    }
    if (this.input.wasActionJustPressed('jump') && this.playerCar?.grounded) {
      this.audio?.playJump();
    }
    if (this.input.wasActionJustPressed('kickBallTest')) {
      this.ball?.applyTestKick({ x: 0, y: 7, z: -32 });
      this.audio?.playImpact(0.85);
    }
    this.input.clearTransitions();

    // Event-driven particles (only when actually boosting, drifting, or ball is supersonic)
    if (this.playerCar?.isBoosting && Math.random() < this.quality.particleScale) {
      this._rearVec.set(0, 0.05, -2.35).applyQuaternion(this.playerCar.mesh.quaternion).add(this.playerCar.mesh.position);
      this.particles?.emit({
        x: this._rearVec.x + (Math.random() - 0.5) * 0.6,
        y: this._rearVec.y + (Math.random() - 0.5) * 0.2,
        z: this._rearVec.z + (Math.random() - 0.5) * 0.6,
        vx: (Math.random() - 0.5) * 3,
        vy: Math.random() * 1.5,
        vz: (Math.random() - 0.5) * 3,
        color: Math.random() > 0.4 ? '#ff9d24' : '#ffe899',
        life: 0.24,
        startScale: 0.55,
        endScale: 0.05,
      });
    }
    if (this.playerCar?.grounded && this.playerCar.lateralSlip > 6 && Math.random() < 0.6 * this.quality.particleScale) {
      this._rearVec.set((Math.random() - 0.5) * 1.6, -0.35, -1.25).applyQuaternion(this.playerCar.mesh.quaternion).add(this.playerCar.mesh.position);
      this.particles?.emit({
        x: this._rearVec.x,
        y: Math.max(0.15, this._rearVec.y),
        z: this._rearVec.z,
        vx: (Math.random() - 0.5) * 2,
        vy: 0.8 + Math.random() * 1.2,
        vz: (Math.random() - 0.5) * 2,
        color: '#d4d8dd',
        life: 0.42,
        startScale: 0.55,
        endScale: 1.15,
      });
    }
    if (this.ball && this.ball.currState.speed > 18 && Math.random() < 0.65 * this.quality.particleScale) {
      this.particles?.emit({
        x: this.ball.mesh.position.x + (Math.random() - 0.5) * 1.2,
        y: this.ball.mesh.position.y + (Math.random() - 0.5) * 1.2,
        z: this.ball.mesh.position.z + (Math.random() - 0.5) * 1.2,
        color: '#ffd27a',
        life: 0.28,
        startScale: 0.55,
        endScale: 0.02,
      });
    }

    this.audio?.updateVehicle({
      speed: this.playerCar?.currState.speed ?? 0,
      isBoosting: this.playerCar?.isBoosting ?? false,
      lateralSlip: this.playerCar?.lateralSlip ?? 0,
      grounded: this.playerCar?.grounded ?? false,
    });

    this.stadium.update(dt);
    this.lighting.update(dt);
    this.goalEffects.update(dt);
    this.particles.update(dt);

    if (this._cameraMode === 'chase' && this.chaseCamera) {
      this.chaseCamera.update(
        dt,
        this.playerCar.mesh.position,
        this.playerCar.mesh.quaternion,
        this.ball.mesh.position,
        PHYSICS_CONFIG.arena,
      );
    } else {
      this.camera.update(dt);
    }

    this._fpsFrameAccumulator += 1;
    this._fpsTimeAccumulator += dt;
    this._hudElapsed += dt;

    if (this._hudElapsed >= CONFIG.hud.updateIntervalSeconds) {
      if (this._fpsTimeAccumulator > 0) {
        this._currentFps = this._fpsFrameAccumulator / this._fpsTimeAccumulator;
      }
      this._fpsFrameAccumulator = 0;
      this._fpsTimeAccumulator = 0;
      this._hudElapsed = 0;
      this._pushHudUpdate();
    }
  }

  _render(alpha) {
    const controls = this.input ? this.input.getSnapshot() : {};
    const visualDt = Math.min(0.05, PHYSICS_CONFIG.fixedTimeStep);

    this.ball?.syncVisual(alpha, visualDt);
    this.playerCar?.syncVisual(alpha, visualDt, controls);
    this.opponentCar?.syncVisual(alpha, visualDt, {});

    this.renderer.render(this.sceneManager.scene, this.camera.getCamera());
  }

  _pushHudUpdate() {
    if (!this.hud || !this.playerCar || !this.match) return;
    this.hud.update({
      fps: this._currentFps,
      scores: this.match.scores,
      boost: this.playerCar.boost,
      carSpeed: this.playerCar.currState.speed,
      grounded: this.playerCar.grounded,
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
