import { CONFIG } from './Config.js';
import { GameLoop } from './GameLoop.js';
import { Renderer } from '../engine/Renderer.js';
import { SceneManager } from '../engine/SceneManager.js';
import { ResizeManager } from '../engine/ResizeManager.js';
import { Stadium } from '../scene/Stadium.js';
import { Lighting } from '../scene/Lighting.js';
import { Camera } from '../scene/Camera.js';
import { GameCamera } from '../scene/GameCamera.js';
import { GoalEffects } from '../effects/GoalEffects.js';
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
import { CarController } from '../vehicles/CarController.js';
import { InputManager } from '../input/InputManager.js';
import { HUD } from '../ui/HUD.js';

const CAMERA_MODES = ['chase', 'overview', 'orbit'];

/**
 * Central TurboBall application orchestrator.
 * Owns subsystem initialization, the single shared Rapier PhysicsWorld,
 * fixed-timestep vehicle/ball/match updates, camera modes, HUD sync, and resource disposal.
 */
export class Game {
  constructor(container) {
    if (!container) {
      throw new Error('Game requires a valid mount container element.');
    }

    this.container = container;
    this.initialized = false;
    this.disposed = false;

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

      this.renderer = new Renderer(this.container, CONFIG.renderer);
      this.sceneManager = new SceneManager(CONFIG.scene);
      this.camera = new Camera({
        ...CONFIG.camera,
        initialPosition: CONFIG.camera.overviewPosition,
        initialTarget: CONFIG.camera.overviewTarget,
      });
      this.camera.attachOrbitControls(this.renderer.domElement);
      this.chaseCamera = new GameCamera(this.camera.getCamera(), CONFIG.camera);

      this.resizeManager = new ResizeManager(this.container, {
        maxPixelRatio: CONFIG.renderer.maxPixelRatio,
      });

      this._unsubscribers.push(
        this.resizeManager.subscribe((size) => {
          this.renderer.setSize(size);
          this.camera.resize(size);
        }),
      );

      // Build shared parametric arena geometry once for BOTH visuals and Rapier physics.
      this._arenaData = buildArenaGeometry(PHYSICS_CONFIG.arena);
      this._goalSensorSpecs = getGoalSensorSpecs(PHYSICS_CONFIG.arena, PHYSICS_CONFIG.ball.radius);
      this._boostPadSpecs = getBoostPadSpecs(PHYSICS_CONFIG.arena, PHYSICS_CONFIG.boostPads);

      // Stadium must build before Lighting so floodlightAnchors are available.
      this.stadium = new Stadium(CONFIG.stadium, this._arenaData, this._boostPadSpecs);
      this.sceneManager.add(this.stadium.group, 'environment');

      this.lighting = new Lighting(this.stadium.floodlightAnchors, CONFIG.stadium, {
        renderer: this.renderer.instance,
        scene: this.sceneManager.scene,
      });
      this.sceneManager.add(this.lighting.group, 'lighting');

      this.goalEffects = new GoalEffects(CONFIG.stadium);
      this.sceneManager.add(this.goalEffects.group, 'gameplay');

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

      // Dynamic ball & symmetrical Team Blue (player) / Team Orange cars
      this.ball = new Ball(this.physics, PHYSICS_CONFIG.ball, {
        anisotropy: CONFIG.stadium.quality.anisotropy,
      });
      this.sceneManager.add(this.ball.mesh, 'gameplay');

      this.playerCar = new Car(this.physics, PHYSICS_CONFIG.vehicle, {
        id: 'car-blue',
        team: 'blue',
        color: CONFIG.stadium.colors.teamBlue,
        spawn: PHYSICS_CONFIG.spawns.teamA,
      });
      this.sceneManager.add(this.playerCar.mesh, 'gameplay');

      this.opponentCar = new Car(this.physics, PHYSICS_CONFIG.vehicle, {
        id: 'car-orange',
        team: 'orange',
        color: CONFIG.stadium.colors.teamOrange,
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
          onBoostCollected: ({ vehicleId, amount }) => this._handleBoostCollected(vehicleId, amount),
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
    if (this.loop) {
      this.loop.stop();
    }
  }

  resetMatch() {
    if (!this.match) return;
    this.match.resetKickoff();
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
    const next = CAMERA_MODES[(idx + 1) % CAMERA_MODES.length];
    this.setCameraMode(next);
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
  }

  getDebugState() {
    if (!this.initialized || !this.ball || !this.playerCar) {
      return null;
    }
    return {
      running: this.loop?.isRunning ?? false,
      frameCount: this.loop?.frameCount ?? 0,
      fixedStepCount: this.physics?.stepCount ?? 0,
      fps: this._currentFps,
      bodyCount: this.physics?.bodyCount ?? 0,
      colliderCount: this.physics?.colliderCount ?? 0,
      arenaTriangles: this._arenaTriangleCount,
      floodlightCount: this.stadium?.floodlightAnchors?.length ?? 0,
      cameraMode: this._cameraMode,
      ballCam: this.chaseCamera?.ballCam ?? true,
      canvasSize: this.resizeManager?.size ?? null,
      arena: { ...PHYSICS_CONFIG.arena },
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
        surfaceNormal: { ...this.playerCar.surfaceNormal },
      },
      input: this.input?.getSnapshot() ?? {},
    };
  }

  dispose() {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.initialized = false;

    document.removeEventListener('visibilitychange', this._handleVisibilityChange);

    for (const unsubscribe of this._unsubscribers) {
      unsubscribe();
    }
    this._unsubscribers.length = 0;

    if (this.loop) {
      this.loop.dispose();
      this.loop = null;
    }

    if (this.resizeManager) {
      this.resizeManager.dispose();
      this.resizeManager = null;
    }

    if (this.input) {
      this.input.dispose();
      this.input = null;
    }

    if (this.playerCar) {
      this.playerCar.dispose();
      this.playerCar = null;
    }

    if (this.opponentCar) {
      this.opponentCar.dispose();
      this.opponentCar = null;
    }

    if (this.ball) {
      this.ball.dispose();
      this.ball = null;
    }

    if (this.goalEffects) {
      this.goalEffects.dispose();
      this.goalEffects = null;
    }

    if (this.stadium) {
      this.stadium.dispose();
      this.stadium = null;
    }

    if (this.lighting) {
      this.lighting.dispose();
      this.lighting = null;
    }

    this.chaseCamera = null;
    this.playerController = null;
    this.match = null;

    if (this.camera) {
      this.camera.dispose();
      this.camera = null;
    }

    if (this.sceneManager) {
      this.sceneManager.dispose();
      this.sceneManager = null;
    }

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }

    if (this.physics) {
      this.physics.dispose();
      this.physics = null;
    }

    if (this.hud) {
      this.hud.dispose();
      this.hud = null;
    }
  }

  _handleGoalScored(event) {
    this.goalEffects?.trigger(event.end);
    this.stadium?.updateScoreboard(event.scores.blue, event.scores.orange);
    this.hud?.setStatus(event.scoringTeam === 'blue' ? 'GOAL — BLUE SCORES!' : 'GOAL — ORANGE SCORES!');
    this._pushHudUpdate();
  }

  _handleBoostCollected(vehicleId, amount) {
    const car =
      vehicleId === this.playerCar?.id
        ? this.playerCar
        : vehicleId === this.opponentCar?.id
          ? this.opponentCar
          : null;
    if (!car) return false;
    return car.addBoost(amount);
  }

  _resetEntitiesToKickoff() {
    this.ball?.reset(PHYSICS_CONFIG.spawns.ball);
    this.playerCar?.reset(PHYSICS_CONFIG.spawns.teamA, true);
    this.opponentCar?.reset(PHYSICS_CONFIG.spawns.teamB, true);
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

    this.match.processSensorEvents();
    this.match.fixedUpdate(fixedDt);
  }

  _update(dt) {
    if (this.input.wasActionJustPressed('resetMatch')) {
      this.resetMatch();
    }
    if (this.input.wasActionJustPressed('toggleCamera')) {
      this.cycleCameraMode();
    }
    if (this.input.wasActionJustPressed('toggleBallCam')) {
      this.toggleBallCam();
    }
    if (this.input.wasActionJustPressed('triggerGoalEffect')) {
      this.triggerGoalEffect();
    }
    if (this.input.wasActionJustPressed('kickBallTest')) {
      this.ball?.applyTestKick({ x: 0, y: 7, z: -32 });
    }
    this.input.clearTransitions();

    this.stadium.update(dt);
    this.lighting.update(dt);
    this.goalEffects.update(dt);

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
    const steerInput = this.input
      ? (this.input.isActionDown('steerRight') ? 1 : 0) -
        (this.input.isActionDown('steerLeft') ? 1 : 0)
      : 0;
    const visualDt = Math.min(0.05, PHYSICS_CONFIG.fixedTimeStep);

    this.ball?.syncVisual(alpha);
    this.playerCar?.syncVisual(alpha, visualDt, steerInput);
    this.opponentCar?.syncVisual(alpha, visualDt, 0);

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
      cameraMode:
        this._cameraMode === 'chase'
          ? this.chaseCamera?.ballCam
            ? 'Chase (Ball)'
            : 'Chase (Car)'
          : this._cameraMode === 'overview'
            ? 'Overview'
            : 'Orbit',
      fixedStepCount: this.physics?.stepCount ?? 0,
    });
  }

  _handleVisibilityChange() {
    if (!document.hidden && this.loop) {
      this.loop.resetTiming();
    }
  }
}
