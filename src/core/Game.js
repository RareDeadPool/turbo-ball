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
 * Central TurboBall application orchestrator (v0.5.0).
 * Integrates GLTF Dodge Challenger GT adapter (with procedural widebody Challenger fallback),
 * double-Space front-flip physics state machine, soft tyre smoke, skid marks, exhaust plumes,
 * dynamic car & ball ribbon trails, impact feedback, camera shake/FOV, and audio hooks.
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
    this.smoke = null;
    this.skids = null;
    this.ballTrail = null;
    this.carTrail = null;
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
    this._statusBannerTimer = 0;
    this._skidEmitTimer = 0;
    this._smokeEmitTimer = 0;
    this._powerShotActive = false;

    this._rearVec = new THREE.Vector3();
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

      this.smoke = new SoftSmokeSystem();
      this.sceneManager.add(this.smoke.group, 'gameplay');

      this.skids = new SkidMarkSystem();
      this.sceneManager.add(this.skids.group, 'gameplay');

      this.ballTrail = new RibbonTrail({
        maxPoints: 24,
        baseWidth: 2.35,
        color: '#ffb238',
        maxOpacity: 0.48,
        name: 'ball-speed-trail',
      });
      this.sceneManager.add(this.ballTrail.mesh, 'gameplay');

      this.carTrail = new RibbonTrail({
        maxPoints: 18,
        baseWidth: 1.05,
        color: '#4eb2ff',
        maxOpacity: 0.42,
        name: 'car-boost-trail',
      });
      this.sceneManager.add(this.carTrail.mesh, 'gameplay');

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

      // Attempts GLTF load from public/assets/models/dodge_challenger_gt.glb first,
      // seamlessly falling back to the reference-matched Challenger widebody model.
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
    this.loop?.stop();
  }

  resetMatch() {
    if (!this.match) return;
    this.match.resetKickoff();
    this._pushHudUpdate();
  }

  cycleQuality() {
    const idx = QUALITY_ORDER.indexOf(this.quality.id);
    this.quality = getQualityPreset(QUALITY_ORDER[(idx + 1) % QUALITY_ORDER.length]);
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
    this.chaseCamera?.addShake(0.95);
    const zGoal = targetEnd * (PHYSICS_CONFIG.arena.length * 0.5);
    this.particles?.burst(
      { x: 0, y: 4.5, z: zGoal - targetEnd * 1.2 },
      {
        count: Math.round(52 * this.quality.particleScale),
        speed: 20,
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
        assetSource: this.playerCar.assetSource,
        hasAnimatedWheels: this.playerCar.hasAnimatedWheels,
        state: this.playerController?.state ?? 'grounded',
        dodgeAvailable: this.playerController?.dodgeAvailable ?? true,
        flipCount: this.playerController?.lastFlipCount ?? 0,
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
    this.smoke?.dispose(); this.smoke = null;
    this.skids?.dispose(); this.skids = null;
    this.ballTrail?.dispose(); this.ballTrail = null;
    this.carTrail?.dispose(); this.carTrail = null;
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

  _setTemporaryBanner(text, seconds = 1.4) {
    this.hud?.setStatus(text);
    this._statusBannerTimer = seconds;
  }

  _handleGoalScored(event) {
    this.triggerGoalEffect(event.end);
    this.stadium?.updateScoreboard(event.scores.blue, event.scores.orange);
    this._setTemporaryBanner(
      event.scoringTeam === 'blue' ? 'GOAL — BLUE SCORES!' : 'GOAL — ORANGE SCORES!',
      CONFIG.match.goalResetDelay,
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
      this.audio?.playBoostPickup(pad.type === 'large');
      this.particles?.burst(
        { x: pad.position.x, y: 0.7, z: pad.position.z },
        { count: 14, speed: 7, color: '#ffc94d', life: 0.35, startScale: 0.5, gravity: 2 },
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
    const isDodgeHit = Boolean(isPlayerHit && this.playerController?.isDodgeHitActive);

    const ballSpeed = this.ball?.currState.speed ?? 0;
    const strength = Math.min(1.0, Math.max(0.25, ballSpeed / 30));

    this.ball?.triggerImpactFlash(isDodgeHit ? 1.4 : strength);
    this.chaseCamera?.addShake(isDodgeHit ? 0.8 : strength * 0.4);
    this.audio?.playImpact(isDodgeHit ? 1.0 : strength);

    if (this.ball) {
      this.particles?.burst(this.ball.currState.position, {
        count: Math.round((isDodgeHit ? 28 : 12) * this.quality.particleScale),
        speed: isDodgeHit ? 18 : 9 + strength * 6,
        color: isDodgeHit ? '#4eb2ff' : '#ffe08a',
        life: isDodgeHit ? 0.45 : 0.32,
        startScale: isDodgeHit ? 0.72 : 0.45,
        gravity: -5,
      });
    }

    if (isDodgeHit) {
      this._powerShotActive = true;
      this.ballTrail?.setColor('#4eb2ff');
      this._setTemporaryBanner('POWER SHOT! (FLIP HIT)', 1.25);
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
    this.ballTrail?.clear();
    this.carTrail?.clear();
    this.skids?.clear();
    this._prevBallSpeed = 0;
    this._powerShotActive = false;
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

    if (this.playerCar.justJumped) {
      this.audio?.playJump();
      this.smoke?.emit({
        x: this.playerCar.currState.position.x,
        y: Math.max(0.25, this.playerCar.currState.position.y - 0.35),
        z: this.playerCar.currState.position.z,
        startSize: 1.4, endSize: 3.6, life: 0.45, maxAlpha: 0.32, color: '#cbd2d9',
      });
    }

    if (this.playerCar.justFlipped) {
      this.chaseCamera?.addShake(0.32);
      this.audio?.playJump();
      this.particles?.burst(this.playerCar.currState.position, {
        count: Math.round(14 * this.quality.particleScale),
        speed: 8,
        color: '#4eb2ff',
        life: 0.32,
        startScale: 0.55,
        gravity: 0,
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
            startSize: 1.1, endSize: 3.4, life: 0.55, maxAlpha: 0.36, color: '#cfd4da',
          });
        }
      }
    }

    // Detect sharp non-car ball wall/floor impacts
    const ballSpeed = this.ball.currState.speed;
    if (Math.abs(ballSpeed - this._prevBallSpeed) > 7.5) {
      const strength = Math.min(1, Math.abs(ballSpeed - this._prevBallSpeed) / 28);
      this.ball.triggerImpactFlash(strength);
      this.audio?.playImpact(strength * 0.85);
      this.chaseCamera?.addShake(strength * 0.22);
      this.particles?.burst(this.ball.currState.position, {
        count: Math.round(8 * this.quality.particleScale),
        speed: 6 + strength * 6,
        color: '#ffe08a',
        life: 0.3,
        startScale: 0.42,
        gravity: -4,
      });
    }
    this._prevBallSpeed = ballSpeed;

    this.match.processSensorEvents((contact) => this._handlePhysicsContact(contact));
    this.match.fixedUpdate(fixedDt);
  }

  _update(dt) {
    // Queue distinct non-repeat Space presses right before clearing edge states.
    if (this.input.wasActionJustPressed('jump')) {
      this.playerController?.queueJumpPress();
    }
    if (this.input.wasActionJustPressed('resetMatch')) this.resetMatch();
    if (this.input.wasActionJustPressed('toggleCamera')) this.cycleCameraMode();
    if (this.input.wasActionJustPressed('toggleBallCam')) this.toggleBallCam();
    if (this.input.wasActionJustPressed('triggerGoalEffect')) this.triggerGoalEffect();
    if (this.input.wasActionJustPressed('cycleQuality')) this.cycleQuality();
    if (this.input.wasActionJustPressed('toggleMute')) {
      const muted = this.audio?.toggleMute();
      this._setTemporaryBanner(muted ? 'Audio Muted (M)' : 'Metro Dome Live', 1.4);
    }
    if (this.input.wasActionJustPressed('kickBallTest')) {
      this.ball?.applyTestKick({ x: 0, y: 7, z: -32 });
      this.audio?.playImpact(0.85);
      this.chaseCamera?.addShake(0.28);
    }
    this.input.clearTransitions();

    if (this._statusBannerTimer > 0) {
      this._statusBannerTimer -= dt;
      if (this._statusBannerTimer <= 0 && !this.match?.goalLocked) {
        this.hud?.setStatus('Metro Dome Live');
      }
    }

    // Soft rear-wheel tyre smoke & skid marks driven strictly by actual drift slip & wheel contacts.
    const car = this.playerCar;
    if (car && car.grounded) {
      const slip = car.lateralSlip;
      const drifting = slip > 3.6 || (car.isHandbraking && car.currState.speed > 4.5);
      if (drifting) {
        this._smokeEmitTimer += dt;
        this._skidEmitTimer += dt;
        const smokeInterval = slip > 10 ? 0.025 : 0.048;
        if (this._smokeEmitTimer >= smokeInterval) {
          this._smokeEmitTimer = 0;
          // Emit mainly from rear wheels (indices 2, 3) plus light front on hard slip
          const startIdx = slip > 12 ? 0 : 2;
          for (let i = startIdx; i < 4; i++) {
            const c = car.wheelContacts[i];
            if (!c) continue;
            this.smoke?.emit({
              x: c.x + (Math.random() - 0.5) * 0.25,
              y: c.y + 0.16,
              z: c.z + (Math.random() - 0.5) * 0.25,
              vx: (Math.random() - 0.5) * 1.4,
              vy: 0.7 + Math.random() * 0.6,
              vz: (Math.random() - 0.5) * 1.4,
              startSize: 0.95,
              endSize: 3.4 + Math.min(1.6, slip * 0.08),
              life: 0.75 + Math.random() * 0.35,
              maxAlpha: Math.min(0.46, 0.2 + slip * 0.015),
              color: Math.random() > 0.4 ? '#d4d8dd' : '#aeb5bc',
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

    // Boost exhaust ember particles at actual Dodge nozzle coordinates.
    if (car?.isBoosting && Math.random() < this.quality.particleScale) {
      for (const ep of car.exhaustPositions) {
        this._rearVec.copy(ep).applyQuaternion(car.mesh.quaternion).add(car.mesh.position);
        this.particles?.emit({
          x: this._rearVec.x + (Math.random() - 0.5) * 0.16,
          y: this._rearVec.y + (Math.random() - 0.5) * 0.1,
          z: this._rearVec.z + (Math.random() - 0.5) * 0.16,
          vx: (Math.random() - 0.5) * 2.2,
          vy: (Math.random() - 0.5) * 1.2,
          vz: (Math.random() - 0.5) * 2.2,
          color: Math.random() > 0.35 ? '#ff9d24' : '#ffe899',
          life: 0.22,
          startScale: 0.45,
          endScale: 0.04,
        });
      }
    }

    // Velocity-responsive ribbon trails for both ball and car.
    const camPos = this.camera.getCamera().position;
    if (this.ball && this.ballTrail) {
      const bSpeed = this.ball.currState.speed;
      const trailActive = bSpeed > 11.5;
      const ratio = Math.min(1, Math.max(0, (bSpeed - 11.5) / 28));
      this.ballTrail.update(this.ball.mesh.position, camPos, {
        active: trailActive,
        widthScale: 0.65 + ratio * 0.65,
        opacityScale: 0.25 + ratio * 0.75,
      });
      if (bSpeed < 8 && this._powerShotActive) {
        this._powerShotActive = false;
        this.ballTrail.setColor('#ffb238');
      }
    }
    if (car && this.carTrail) {
      const cSpeed = car.currState.speed;
      const carActive = car.isBoosting || this.playerController?.state === 'dodging' || cSpeed > 27;
      this._tmpVec.set(0, 0.05, -2.3).applyQuaternion(car.mesh.quaternion).add(car.mesh.position);
      this.carTrail.update(this._tmpVec, camPos, {
        active: carActive,
        widthScale: car.isBoosting ? 1.15 : 0.85,
        opacityScale: car.isBoosting ? 0.95 : 0.5,
      });
    }

    this.audio?.updateVehicle({
      speed: car?.currState.speed ?? 0,
      isBoosting: car?.isBoosting ?? false,
      lateralSlip: car?.lateralSlip ?? 0,
      grounded: car?.grounded ?? false,
    });

    this.stadium.update(dt);
    this.lighting.update(dt);
    this.goalEffects.update(dt);
    this.particles.update(dt);
    this.smoke.update(dt);
    this.skids.update(dt);

    if (this._cameraMode === 'chase' && this.chaseCamera && car) {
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
