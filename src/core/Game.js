import * as THREE from 'three';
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
import { PhysicsWorld, eulerToQuaternion } from '../physics/PhysicsWorld.js';
import { PHYSICS_CONFIG } from '../physics/PhysicsConfig.js';
import { InputManager } from '../input/InputManager.js';
import { HUD } from '../ui/HUD.js';

/**
 * Central application orchestrator.
 * Owns subsystem creation, initialization order, the fixed-step physics loop,
 * render synchronization, and clean resource disposal.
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
    this.lighting = null;
    this.stadium = null;
    this.goalEffects = null;
    this.physics = null;
    this.loop = null;

    this._unsubscribers = [];
    this._testBody = null;
    this._testMesh = null;
    this._prevTestState = null;
    this._currTestState = null;
    this._arenaColliderCount = 0;

    this._chaseEnabled = false;
    this._lastGoalEnd = -1;
    // Reference stand-in point until vehicles are implemented.
    this._chaseStandInPos = new THREE.Vector3(0, 0.6, -18);

    // Reusable Three.js scratch math objects to avoid per-frame allocations.
    this._prevPosVec = new THREE.Vector3();
    this._currPosVec = new THREE.Vector3();
    this._prevQuat = new THREE.Quaternion();
    this._currQuat = new THREE.Quaternion();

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
      this.hud.setStatus('Initializing renderer...');

      this.renderer = new Renderer(this.container, CONFIG.renderer);
      this.sceneManager = new SceneManager(CONFIG.scene);
      this.camera = new Camera(CONFIG.camera);
      this.camera.attachOrbitControls(this.renderer.domElement);
      this.chaseCamera = new GameCamera(this.camera.getCamera(), CONFIG.stadium);

      this.resizeManager = new ResizeManager(this.container, {
        maxPixelRatio: CONFIG.renderer.maxPixelRatio,
      });

      this._unsubscribers.push(
        this.resizeManager.subscribe((size) => {
          this.renderer.setSize(size);
          this.camera.resize(size);
        }),
      );

      // Stadium must be built first so Lighting can attach spotlights to floodlightAnchors.
      this.stadium = new Stadium(CONFIG.stadium);
      this.sceneManager.add(this.stadium.group, 'environment');

      this.lighting = new Lighting(this.stadium.floodlightAnchors, CONFIG.stadium);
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

      const arena = this.physics.createArenaColliders(
        PHYSICS_CONFIG.ground,
        PHYSICS_CONFIG.arena,
      );
      this._arenaColliderCount = 1 + arena.colliders.length;
      this._createTestObject();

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
      this.hud.setStatus('Running (Three.js + Rapier)');

      // Render one immediate frame so the initial state is visible right away.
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

  resetTestObject() {
    if (!this.physics || !this._testBody) {
      return;
    }

    const spec = PHYSICS_CONFIG.testObject;
    this.physics.resetBody(this._testBody.rigidBody, {
      position: spec.spawnPosition,
      rotation: eulerToQuaternion(spec.initialTiltEuler),
      linearVelocity: { x: 0, y: 0, z: 0 },
      angularVelocity: spec.initialAngularVelocity,
    });

    const freshState = this.physics.getBodyState(this._testBody.rigidBody);
    this._prevTestState = freshState;
    this._currTestState = freshState;
  }

  toggleCameraMode() {
    this._chaseEnabled = !this._chaseEnabled;
    if (this.camera) {
      this.camera.setOrbitEnabled(!this._chaseEnabled);
      if (!this._chaseEnabled) {
        this.camera.resetPose();
      }
    }
    if (this.chaseCamera) {
      this.chaseCamera.reset();
    }
    this._pushHudUpdate();
  }

  triggerGoalEffect(end) {
    if (!this.goalEffects) {
      return;
    }
    const targetEnd = end === 1 || end === -1 ? end : (this._lastGoalEnd *= -1);
    this._lastGoalEnd = targetEnd;
    this.goalEffects.trigger(targetEnd);
  }

  getDebugState() {
    if (!this.initialized || !this._currTestState) {
      return null;
    }
    return {
      running: this.loop?.isRunning ?? false,
      frameCount: this.loop?.frameCount ?? 0,
      fixedStepCount: this.physics?.stepCount ?? 0,
      fps: this._currentFps,
      bodyCount: this.physics?.bodyCount ?? 0,
      arenaColliderCount: this._arenaColliderCount,
      floodlightCount: this.stadium?.floodlightAnchors?.length ?? 0,
      cameraMode: this._chaseEnabled ? 'chase' : 'orbit',
      canvasSize: this.resizeManager?.size ?? null,
      stadium: {
        width: CONFIG.stadium.field.width,
        length: CONFIG.stadium.field.length,
        wallHeight: CONFIG.stadium.wall.height,
        goal: { ...CONFIG.stadium.goal },
      },
      testObject: {
        position: { ...this._currTestState.position },
        rotation: { ...this._currTestState.rotation },
        speed: this._currTestState.speed,
      },
      goalEffectTime: this.goalEffects?.time ?? 1,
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

    this._testBody = null;
    this._testMesh = null;
    this._prevTestState = null;
    this._currTestState = null;
  }

  _createTestObject() {
    const physicsSpec = PHYSICS_CONFIG.testObject;
    const { halfExtents, spawnPosition, initialTiltEuler, initialAngularVelocity } = physicsSpec;

    this._testBody = this.physics.createDynamicBox({
      halfExtents,
      position: spawnPosition,
      rotation: eulerToQuaternion(initialTiltEuler),
      angularVelocity: initialAngularVelocity,
      friction: physicsSpec.friction,
      restitution: physicsSpec.restitution,
      density: physicsSpec.density,
    });

    const initialState = this.physics.getBodyState(this._testBody.rigidBody);
    this._prevTestState = initialState;
    this._currTestState = initialState;

    const geometry = new THREE.BoxGeometry(
      halfExtents.x * 2,
      halfExtents.y * 2,
      halfExtents.z * 2,
    );
    const material = new THREE.MeshStandardMaterial({
      color: CONFIG.testObject.color,
      roughness: CONFIG.testObject.roughness,
      metalness: CONFIG.testObject.metalness,
    });

    this._testMesh = new THREE.Mesh(geometry, material);
    this._testMesh.name = 'temporary-test-box';
    this._testMesh.castShadow = true;
    this._testMesh.receiveShadow = true;

    this.sceneManager.add(this._testMesh, 'debug');
  }

  _fixedUpdate(_fixedDt) {
    this._prevTestState = this._currTestState;
    this.physics.step();
    this._currTestState = this.physics.getBodyState(this._testBody.rigidBody);
  }

  _update(dt) {
    if (this.input.wasActionJustPressed('resetTest')) {
      this.resetTestObject();
    }
    if (this.input.wasActionJustPressed('toggleCamera')) {
      this.toggleCameraMode();
    }
    if (this.input.wasActionJustPressed('triggerGoalEffect')) {
      this.triggerGoalEffect();
    }
    this.input.clearTransitions();

    this.stadium.update(dt);
    this.lighting.update(dt);
    this.goalEffects.update(dt);

    if (this._chaseEnabled && this.chaseCamera && this._testMesh) {
      this.chaseCamera.update(dt, this._chaseStandInPos, this._testMesh.position);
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
    if (this._testMesh && this._prevTestState && this._currTestState) {
      this._prevPosVec.set(
        this._prevTestState.position.x,
        this._prevTestState.position.y,
        this._prevTestState.position.z,
      );
      this._currPosVec.set(
        this._currTestState.position.x,
        this._currTestState.position.y,
        this._currTestState.position.z,
      );
      this._testMesh.position.lerpVectors(this._prevPosVec, this._currPosVec, alpha);

      this._prevQuat.set(
        this._prevTestState.rotation.x,
        this._prevTestState.rotation.y,
        this._prevTestState.rotation.z,
        this._prevTestState.rotation.w,
      );
      this._currQuat.set(
        this._currTestState.rotation.x,
        this._currTestState.rotation.y,
        this._currTestState.rotation.z,
        this._currTestState.rotation.w,
      );
      this._testMesh.quaternion.slerpQuaternions(this._prevQuat, this._currQuat, alpha);
    }

    this.renderer.render(this.sceneManager.scene, this.camera.getCamera());
  }

  _pushHudUpdate() {
    if (!this.hud || !this._currTestState) {
      return;
    }
    this.hud.update({
      fps: this._currentFps,
      fixedStepCount: this.physics.stepCount,
      testBodyY: this._currTestState.position.y,
      testBodySpeed: this._currTestState.speed,
      bodyCount: this.physics.bodyCount,
      cameraMode: this._chaseEnabled ? 'Chase' : 'Orbit',
    });
  }

  _handleVisibilityChange() {
    if (!document.hidden && this.loop) {
      this.loop.resetTiming();
    }
  }
}
