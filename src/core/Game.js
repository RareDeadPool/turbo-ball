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
import { ArenaVFX } from '../vfx/ArenaVFX.js';
import {
  buildArenaGeometry,
  getGoalSensorSpecs,
  getBoostPadSpecs,
} from '../physics/ArenaGeometry.js';
import { PhysicsWorld } from '../physics/PhysicsWorld.js';
import { PHYSICS_CONFIG } from '../physics/PhysicsConfig.js';
import { Ball } from '../gameplay/Ball.js';
import { Car } from '../vehicles/Car.js';
import { CarController } from '../vehicles/CarController.js';
import { InputManager } from '../input/InputManager.js';
import { applyCameraRelativeSteering } from '../input/cameraRelativeInput.js';
import { SaveManager } from '../utils/SaveManager.js';
import { GameStateManager, GAME_STATES } from '../game/GameStateManager.js';
import { MatchManager } from '../game/MatchManager.js';
import { BOT_NAMES, getKickoffFormation, getShowcaseSpawn } from '../game/SpawnFormations.js';
import { TeamAIController } from '../ai/TeamAIController.js';
import { HUDController } from '../ui/HUDController.js';
import { ArsenalGarage } from '../ui/ArsenalGarage.js';
import { MultiplayerClient } from '../net/MultiplayerClient.js';
import { SnapshotBuffer } from '../net/SnapshotBuffer.js';
import { MultiplayerOverlay } from '../ui/MultiplayerOverlay.js';
import { MatchLoadingScreen } from '../ui/LoadingScreens.js';
import { OrientationManager } from '../mobile/OrientationManager.js';
import { TouchControls } from '../mobile/TouchControls.js';
import { tuneQualityForMobile, isMobileDevice } from '../mobile/MobileOptimizer.js';
import { resolveCarRig } from '../graphics/cars/CarRegistry.js';
import { GLBCarLoader } from '../graphics/cars/GLBCarLoader.js';
import { applyDecalsToRig } from '../graphics/paint/SprayPaintTool.js';
import { autoRigGLBCar } from '../graphics/cars/CarAutoRigger.js';

const CAMERA_MODES = ['chase', 'overview', 'orbit'];
// ALL 8/8 Arsenal slots run real .glb 3D models!
const BOT_CAR_POOL = ['tasman', 'goliath', 'vulcan', 'aftershock', 'scorpion', 'apex_x', 'ronin', 'terminator'];
const TEAM_2V2_COLORS = Object.freeze({
  blue: Object.freeze({ primary: '#0d6eff', accent: '#00e5ff', caliper: '#00e5ff', boostThemeId: 'cyber-cyan' }),
  orange: Object.freeze({ primary: '#ff5a00', accent: '#ff9e2c', caliper: '#ff9e2c', boostThemeId: 'plasma-classic' }),
});
const BOT_LIVERIES = ['dual-stripes', 'gt-offset', 'cyber-hex', 'shards', 'lightning', 'checkered', 'hazard'];
const BOT_FINISHES = ['satin', 'metallic', 'gloss', 'titanium', 'carbon'];
const BOT_RIMS = ['5spoke', 'turbine', 'cyberblade', 'beadlock'];

/**
 * Complete single-player TurboBall orchestrator:
 * - Finite state machine: MAIN_MENU, PRE_KICKOFF, PLAYING, GOAL_SCORED, OVERTIME, MATCH_END, PAUSED.
 * - Reusable spawnCar / clearCars factory with zero memory/body/trail leaks across 1v1, 2v2 & Freeplay.
 * - Live 3D showcase car with real-time accent swatch customization.
 * - Authentic zero-second rule, 2.8s slow-mo goal celebration camera, TeamAIController 2v2 roles,
 *   localStorage career stats & settings persistence, TAB live scoreboard & Freeplay hotkeys.
 */
export class Game {
  constructor(container) {
    if (!container) throw new Error('Game requires a valid mount container element.');

    this.container = container;
    this.initialized = false;
    this.disposed = false;

    this.save = new SaveManager();
    this.fsm = new GameStateManager(GAME_STATES.MAIN_MENU);
    this.quality = tuneQualityForMobile(
      getQualityPreset(this.save.settings.quality ?? CONFIG.renderer.defaultQuality),
    );
    this.orientation = null;
    this.touchControls = null;
    this._tabPinned = false;
    this._resumeGraceTimer = 0;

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
    this.supersonicTrailL = null;
    this.supersonicTrailR = null;
    this.audio = null;
    this.physics = null;
    this.ball = null;
    this.match = null;
    this.teamAI = null;
    this.garage = null;
    this.mp = null;
    this.mpOverlay = null;
    this.matchLoader = null;
    this.loop = null;

    this.isMultiplayer = false;
    this._mpMatchInfo = null;
    this._mpScores = { blue: 0, orange: 0 };
    this._mpClock = '3:00';
    this._mpOvertime = false;
    this._mpStats = [];
    this._mpOffPads = new Set();
    this._mpJumpSeq = 0;
    this._mpInputAccum = 0;
    this._mpLastSnapAt = 0;
    this._mpFirstSnap = true;
    this._snapBuffer = new SnapshotBuffer({ renderDelayMs: 75, maxSnapshots: 16, maxExtrapMs: 120 });
    this._mpMatchQueue = Promise.resolve();

    // Active spawned car entries: [{ id, car, controller, trail, controls }]
    this.carEntries = [];
    this.playerEntry = null;
    this._activeBotControls = new Map();
    this._botSpawnCounter = 0;
    this._savedFog = null;

    this._unsubscribers = [];
    this._arenaData = null;
    this._goalSensorSpecs = [];
    this._boostPadSpecs = [];
    this._cameraMode = CONFIG.camera.initialMode;
    this._playerTeam = this.save.settings.preferredTeam ?? 'blue';
    this._accentPreset = this.save.getAccentPreset();

    this._calloutTimer = 0;
    this._smokeEmitTimer = 0;
    this._skidEmitTimer = 0;
    this._shotCooldown = 0;
    this._saveCooldown = 0;
    this._prevBallSpeed = 0;
    this._prevBallVelZ = 0;
    this._powerShotActive = false;
    this._wasSupersonic = false;
    this._trailFast = false;
    this._aberration = 0;
    this._goalCamOrigin = new THREE.Vector3(0, 4, 0);
    this._goalCamAngle = 0;
    this._menuAngle = 0.55;
    this._endOrbitAngle = 0.4;
    this._focusWinnerCar = null;
    this._elapsed = 0;

    this._rearVec = new THREE.Vector3();
    this._wheelLVec = new THREE.Vector3();
    this._wheelRVec = new THREE.Vector3();
    this._fwdVec = new THREE.Vector3();
    this._tmpVec = new THREE.Vector3();
    this._projVec = new THREE.Vector3();

    this._fpsFrameAccumulator = 0;
    this._fpsTimeAccumulator = 0;
    this._currentFps = 0;
    this._hudElapsed = 0;

    this._handleVisibilityChange = this._handleVisibilityChange.bind(this);
  }

  get playerCar() {
    return this.playerEntry?.car ?? null;
  }

  get playerController() {
    return this.playerEntry?.controller ?? null;
  }

  async init({ onProgress = () => {} } = {}) {
    if (this.disposed) throw new Error('Cannot initialize a disposed Game instance.');
    if (this.initialized) return;

    try {
      onProgress(10, 'INITIALIZING INPUT & AUDIO...');
      this.input = new InputManager({ bindings: CONFIG.input.bindings });
      this.hud = new HUDController(this.container, this.save, {
        onLaunchMatch: (opts) => this.launchMatch(opts),
        onLaunchFreeplay: (opts) => this.launchMatch({ ...opts, mode: 'freeplay' }),
        onOpenGarage: (tab = null) => this.openGarage(tab),
        onOpenMultiplayer: (tab = 'online') => this.openMultiplayer(tab),
        onAccentChange: (preset) => this._applyAccentPreset(preset),
        onTeamChange: (team) => this._previewShowcaseTeam(team),
        onSettingsChange: (patch) => this._applySettings(patch),
        onResume: () => this.togglePause(false),
        onRestart: () => this.restartCurrentMatch(),
        onMainMenu: () => this.returnToMainMenu(),
        onReturnToParty: () => this.returnToParty(),
        onCycleQuality: () => this.cycleQuality(),
        onPauseToggle: () => this.togglePause(),
        onRequestFullscreen: () => this.orientation?.requestLandscapeFullscreen(),
        onToggleScoreboard: () => { this._tabPinned = !this._tabPinned; },
        onRecenter: () => this.toggleBallCam(),
      });
      this.orientation = new OrientationManager(this.hud.root, {
        onForcePause: () => {
          if (this.fsm.canPause && this.fsm.state !== GAME_STATES.PAUSED) {
            this.togglePause(true);
          }
        },
        onResizeNeeded: () => this.resizeManager?.forceUpdate(),
      });
      this.touchControls = new TouchControls(this.hud.root, {
        onJump: () => {
          if (this.fsm.isDrivingLocked || this.fsm.state === GAME_STATES.PAUSED) return;
          if (this.isMultiplayer) {
            this._mpJumpSeq += 1;
            const ctrl = this._getPlayerControls();
            this.mp?.sendInput(ctrl, this._mpJumpSeq);
          } else {
            this.playerController?.queueJumpPress();
          }
        },
        onRecenter: () => this.toggleBallCam(),
        onCameraLook: (dx, dy) => {
          if (this.fsm.state === GAME_STATES.PAUSED || this.fsm.state === GAME_STATES.GARAGE) return;
          this.chaseCamera?.applyLookDelta(dx, dy, 1.95);
        },
      });
      this.touchControls.setConfig({
        mode: this.save.settings.touchControls ?? 'auto',
        opacity: this.save.settings.touchOpacity ?? 0.9,
        scale: this.save.settings.touchScale ?? 1.0,
      });
      this.hud.setStatus('Loading Glacial Dome...');
      this.matchLoader = new MatchLoadingScreen(this.hud.root);

      this.audio = new AudioManager();
      this.audio.setVolume(this.save.settings.volume);
      this.audio.setMuted(this.save.settings.muted);

      onProgress(22, 'INITIALIZING WEBGL2 RENDERER...');
      this.renderer = new Renderer(this.container, CONFIG.renderer, this.quality);
      this.sceneManager = new SceneManager(CONFIG.scene);
      this.camera = new Camera({
        ...CONFIG.camera,
        fov: this.save.settings.cameraFov ?? CONFIG.camera.fov,
        initialPosition: CONFIG.camera.overviewPosition,
        initialTarget: CONFIG.camera.overviewTarget,
      });
      this.camera.attachOrbitControls(this.renderer.domElement);
      this.chaseCamera = new GameCamera(
        this.camera.getCamera(),
        {
          ...CONFIG.camera,
          fov: this.save.settings.cameraFov ?? CONFIG.camera.fov,
          mouseSensitivity: this.save.settings.mouseSensitivity ?? 1.0,
        },
        { onPointerLockChange: () => this._pushHudUpdate() },
      );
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

      onProgress(36, 'BUILDING GLACIAL DOME ARENA...');
      this._arenaData = buildArenaGeometry(PHYSICS_CONFIG.arena);
      this._goalSensorSpecs = getGoalSensorSpecs(PHYSICS_CONFIG.arena, PHYSICS_CONFIG.ball.radius);
      this._boostPadSpecs = getBoostPadSpecs(PHYSICS_CONFIG.arena, PHYSICS_CONFIG.boostPads);

      this.stadium = new Stadium(
        { ...CONFIG.stadium, quality: { ...CONFIG.stadium.quality, anisotropy: this.quality.anisotropy } },
        this._arenaData,
        this._boostPadSpecs,
      );
      this.stadium.setQuality(this.quality.id);
      this.sceneManager.add(this.stadium.group, 'environment');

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

      onProgress(56, 'INITIALIZING RAPIER 3D PHYSICS...');
      this.physics = new PhysicsWorld(PHYSICS_CONFIG);
      await this.physics.init();
      if (this.disposed) {
        this.dispose();
        return;
      }

      this.physics.createArenaTrimesh(this._arenaData.collider, PHYSICS_CONFIG.arena);

      onProgress(70, 'LOADING MATCH BALL & SENSORS...');
      this.ball = new Ball(this.physics, PHYSICS_CONFIG.ball, {
        anisotropy: this.quality.anisotropy,
      });
      this.sceneManager.add(this.ball.mesh, 'gameplay');
      await this.ball.ready;

      this.teamAI = new TeamAIController(PHYSICS_CONFIG.arena, {
        difficulty: this.save.settings.lastDifficulty ?? 'pro',
        boostPadSpecs: this._boostPadSpecs,
      });

      this.match = new MatchManager(
        this.physics,
        this.fsm,
        this._goalSensorSpecs,
        this._boostPadSpecs,
        {
          ballRadius: PHYSICS_CONFIG.ball.radius,
          // 0.785 sim-s at 0.28x slow-mo === ~2.8s real-world cinematic goal celebration!
          goalCelebrationSeconds: 0.785,
          kickoffCountdownSeconds: 3.0,
          onCountdownTick: (val) => this._handleCountdownTick(val),
          onGoalScored: (info) => this._handleGoalScored(info),
          onBoostCollected: ({ pad, vehicleId, amount }) => this._handleBoostCollected(pad, vehicleId, amount),
          onBoostPadStateChange: (padId, active) => this.stadium?.setBoostPadActive(padId, active),
          onKickoffReset: (idx) => this._resetEntitiesForKickoff(idx),
          onOvertimeStart: () => this._handleOvertimeStart(),
          onMatchEnd: (summary) => this._handleMatchEnd(summary),
          onStatEvent: (ev) => this.hud?.pushFeedEvent(ev.label, ev.team),
        },
      );

      this._unsubscribers.push(
        this.fsm.subscribe(({ state }) => this._onStateChange(state)),
      );

      this.garage = new ArsenalGarage(this.hud.root, this.save, this.camera, this.renderer.domElement, {
        onExit: () => this.closeGarage(),
      });
      this.sceneManager.add(this.garage.group, 'gameplay');

      this.mp = new MultiplayerClient();
      this.mpOverlay = new MultiplayerOverlay(this.hud.root, this.save, this.mp, {
        onProfileChange: () => this.hud?.menus.refreshPlayerName(),
        onClose: () => {},
        onPlayOffline: (mode) => this.launchMatch({
          mode: mode || '2v2',
          difficulty: this.save.settings.lastDifficulty || 'pro',
          durationSeconds: this.save.settings.lastDuration || 180,
          team: this._playerTeam || 'blue',
        }),
      });
      this.mp.on('matchStart', (info) => {
        this._mpMatchQueue = this._mpMatchQueue.then(() => this._startMultiplayerMatch(info));
      });
      this.mp.on('snap', (snap) => this._applyNetworkSnapshot(snap));
      this.mp.on('returnedToLobby', () => this._exitMultiplayerToParty());

      // Build live 3D MAIN_MENU showcase car on center ice
      onProgress(86, 'COMPILING PBR MATERIALS & VEHICLE RIG...');
      await this._spawnShowcaseScene();
      onProgress(95, 'WARMING UP SHADERS...');
      this.hud.setGameState(GAME_STATES.MAIN_MENU, false);
      this.hud.setStatus('Glacial Dome Ready');

      // Auto-open Party overlay when opening a ?party=CODE invite link
      const inviteCode = new URLSearchParams(window.location.search).get('party');
      if (inviteCode) {
        this.openMultiplayer('party', inviteCode);
      }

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

  /** Reusable vehicle factory used identically by Showcase, Freeplay (1), 1v1 (2), and 2v2 (4). */
  async spawnCar({ id, name, team, isBot, accentColor, spawn, carId = null, loadout = null, forceTeamColors = false, networkDriven = false, isLocal = !isBot }) {
    let resolvedCarId = carId;
    let resolvedLoadout = loadout;
    let resolvedAccent = accentColor;

    if (isLocal && !isBot) {
      resolvedCarId = resolvedCarId ?? this.save.selectedCarId;
      resolvedLoadout = { ...(resolvedLoadout ?? this.save.getCarLoadout(resolvedCarId)) };
      resolvedAccent = resolvedLoadout.accentColor || accentColor;
    } else if (!isBot) {
      // Remote human player in multiplayer
      const isBlue = team === 'blue';
      resolvedCarId = resolvedCarId ?? 'terminator';
      resolvedLoadout = {
        primaryColor: isBlue ? '#1264d4' : '#e85d14',
        secondaryColor: isBlue ? '#dff4ff' : '#ffe2b8',
        useGradient: false,
        finish: 'metallic',
        livery: 'dual-stripes',
        liveryOpacity: 0.9,
        liveryScale: 1.0,
        wear: 0.25,
        rimStyle: '5spoke',
        rimColor: '#c8d8e6',
        caliperColor: accentColor || (isBlue ? '#4ec0ff' : '#ffa247'),
        accentColor: accentColor || (isBlue ? '#4ec0ff' : '#ffa247'),
        boostThemeId: isBlue ? 'cyber-cyan' : 'plasma-classic',
        customBoostColor: '',
      };
      resolvedAccent = resolvedLoadout.accentColor;
    } else {
      const idx = this._botSpawnCounter++;
      resolvedCarId = resolvedCarId ?? BOT_CAR_POOL[idx % BOT_CAR_POOL.length];
      const isBlue = team === 'blue';
      resolvedLoadout = {
        primaryColor: isBlue ? (idx % 2 === 0 ? '#1264d4' : '#0f8ab8') : (idx % 2 === 0 ? '#e85d14' : '#d43a24'),
        secondaryColor: isBlue ? '#dff4ff' : '#ffe2b8',
        useGradient: idx % 3 === 0,
        finish: BOT_FINISHES[idx % BOT_FINISHES.length],
        livery: BOT_LIVERIES[idx % BOT_LIVERIES.length],
        liveryOpacity: 0.9,
        liveryScale: 1.0,
        wear: 0.32,
        rimStyle: BOT_RIMS[idx % BOT_RIMS.length],
        rimColor: isBlue ? '#c8d8e6' : '#2a2e36',
        caliperColor: isBlue ? '#4ec0ff' : '#ffa247',
        accentColor: isBlue ? CONFIG.vehicleAssets.playerAccent : CONFIG.vehicleAssets.opponentAccent,
        boostThemeId: isBlue ? 'cyber-cyan' : 'plasma-classic',
        customBoostColor: '',
      };
      resolvedAccent = resolvedLoadout.accentColor;
    }

    // In 2v2, strictly enforce crisp Blue vs Orange team colors on ALL 4 cars regardless of custom paint!
    const teamPalette = forceTeamColors ? (TEAM_2V2_COLORS[team] ?? TEAM_2V2_COLORS.blue) : null;
    if (teamPalette) {
      resolvedLoadout = {
        ...resolvedLoadout,
        primaryColor: teamPalette.primary,
        accentColor: teamPalette.accent,
        caliperColor: teamPalette.caliper,
        boostThemeId: teamPalette.boostThemeId,
        customBoostColor: '',
      };
      resolvedAccent = teamPalette.accent;
    }

    let model;
    const customDropped = isLocal && !isBot ? this.garage?.getCustomGLB?.() : null;
    if (isLocal && !isBot && customDropped?.file && resolvedCarId === '__custom__') {
      const loaded = await GLBCarLoader.loadFromFile(customDropped.file);
      model = autoRigGLBCar('__custom__', loaded.scene, {
        calibration: customDropped.calibration,
        config: resolvedLoadout,
        targetLength: 4.55,
      });
    } else {
      const calOverride = isLocal && !isBot ? this.garage?.getCalibrationOverride?.(resolvedCarId) : null;
      model = await resolveCarRig(
        resolvedCarId,
        { ...resolvedLoadout, anisotropy: this.quality.anisotropy },
        calOverride,
      );
    }

    if (teamPalette) {
      model.setPrimaryColor?.(teamPalette.primary);
      model.setAccentColor?.(teamPalette.accent);
      model.setCaliperColor?.(teamPalette.caliper);
    }

    const car = new Car(this.physics, PHYSICS_CONFIG.vehicle, {
      id,
      name,
      isBot,
      team,
      color: resolvedLoadout.primaryColor || (team === 'blue' ? '#146ee0' : '#e85d14'),
      accentColor: resolvedAccent,
      spawn,
      model,
      networkDriven,
    });
    if (isLocal && !isBot && Array.isArray(resolvedLoadout.decals) && resolvedLoadout.decals.length > 0) {
      applyDecalsToRig(model, resolvedLoadout.decals);
    } else if (isLocal && !isBot && resolvedLoadout.sprayDataUrl && car.paintEngine) {
      car.paintEngine.loadSprayDataURL(resolvedLoadout.sprayDataUrl);
    }
    this.sceneManager.add(car.mesh, 'gameplay');

    const controller = new CarController(car, this.physics, PHYSICS_CONFIG.vehicle);
    const trail = new RibbonTrail({
      maxPoints: isBot ? 16 : 18,
      baseWidth: isBot ? 1.0 : 1.08,
      color: resolvedAccent,
      maxOpacity: isBot ? 0.42 : 0.46,
      name: `car-trail-${id}`,
    });
    this.sceneManager.add(trail.mesh, 'gameplay');

    const entry = { id, car, controller, trail, controls: {} };
    this.carEntries.push(entry);
    return entry;
  }

  openMultiplayer(tab = 'online', autoJoinCode = null) {
    this.hud?.menus.openModeSelect(false);
    this.hud?.menus.showPanel('play');
    this.mpOverlay?.open(tab, autoJoinCode);
  }

  async _startMultiplayerMatch(info) {
    if (this.fsm.state === GAME_STATES.GARAGE) {
      await this.closeGarage();
    }
    if (isMobileDevice()) {
      this.orientation?.requestLandscapeFullscreen();
    }
    this.audio?.unlock();
    this.mpOverlay?.hideForMatch();
    this.hud?.menus.openModeSelect(false);
    this.hud?.menus.showPanel('play');

    this.isMultiplayer = true;
    this._mpMatchInfo = info;
    this._playerTeam = info.youTeam === 'orange' ? 'orange' : 'blue';
    this._mpScores = { blue: 0, orange: 0 };
    this._mpClock = `${Math.floor((info.durationSeconds || 180) / 60)}:00`;
    this._mpOvertime = false;
    this._mpStats = [];
    this._mpOffPads = new Set();
    this._mpJumpSeq = 0;
    this._mpInputAccum = 0;
    this._mpLastSnapAt = performance.now();
    this._mpFirstSnap = true;
    this._snapBuffer.clear();
    this._botSpawnCounter = 0;

    const modeTag = info.partyCode
      ? `PARTY ${info.partyCode} // ${info.mode.toUpperCase()} • ${Math.floor((info.durationSeconds || 180) / 60)}:00`
      : `ONLINE ${info.mode.toUpperCase()} // ${Math.floor((info.durationSeconds || 180) / 60)}:00`;
    this.matchLoader?.show({
      modeLabel: modeTag,
      blue: info.roster.filter((r) => r.team === 'blue'),
      orange: info.roster.filter((r) => r.team === 'orange'),
      status: 'SYNCING ARENA & PLAYER RIGS...',
    });

    this.clearCars();
    this.ball.mesh.visible = true;
    this.indicators.group.visible = true;
    this.stadium?.updateScoreboard(0, 0);
    for (const spec of this._boostPadSpecs) this.stadium?.setBoostPadActive(spec.id, true);

    const defaultSpawn = getShowcaseSpawn();
    for (let i = 0; i < info.roster.length; i++) {
      const r = info.roster[i];
      const isLocal = r.id === info.youId;
      this.matchLoader?.setProgress(
        22 + Math.round(((i + 1) / info.roster.length) * 62),
        `LOADING ${r.name}...`,
      );
      const entry = await this.spawnCar({
        id: r.id,
        name: r.name,
        team: r.team,
        isBot: r.isBot,
        isLocal,
        carId: r.carId,
        accentColor: r.accentColor,
        spawn: defaultSpawn,
        forceTeamColors: info.mode === '2v2',
        networkDriven: true,
      });
      if (isLocal) this.playerEntry = entry;
    }

    this.loop?.setTimeScale(1.0);
    this.fsm.transition(GAME_STATES.PRE_KICKOFF);
    this.setCameraMode('chase');
    this.hud?.setStatus(
      info.partyCode ? `Party ${info.partyCode} · ${info.mode.toUpperCase()}` : `Online ${info.mode.toUpperCase()}`,
    );
    this._pushHudUpdate();
    await this.matchLoader?.hide({ minDurationMs: 650 });
  }

  _applyNetworkSnapshot(snap) {
    if (!this.isMultiplayer || !snap) return;
    const snapInstant = this._mpFirstSnap;
    this._mpFirstSnap = false;
    this._mpLastSnapAt = performance.now();
    this._snapBuffer.push(snap, this._mpLastSnapAt);

    if (snap.sc) {
      this._mpScores = { blue: snap.sc[0], orange: snap.sc[1] };
      this.stadium?.updateScoreboard(snap.sc[0], snap.sc[1]);
    }
    if (snap.clock) this._mpClock = snap.clock;
    this._mpOvertime = Boolean(snap.ot);
    if (Array.isArray(snap.stats)) this._mpStats = snap.stats;

    if (snapInstant) {
      if (snap.ball && this.ball) this.ball.applyNetworkState(snap.ball, true);
      if (Array.isArray(snap.cars)) {
        for (const cs of snap.cars) {
          const entry = this.carEntries.find((e) => e.id === cs.id);
          entry?.car.applyNetworkState(cs, true);
        }
      }
    }

    if (Array.isArray(snap.offPads)) {
      const nextOff = new Set(snap.offPads);
      for (const spec of this._boostPadSpecs) {
        const wasOff = this._mpOffPads.has(spec.id);
        const nowOff = nextOff.has(spec.id);
        if (wasOff !== nowOff) this.stadium?.setBoostPadActive(spec.id, !nowOff);
      }
      this._mpOffPads = nextOff;
    }

    if (snap.state && snap.state !== this.fsm.state && this.fsm.state !== GAME_STATES.PAUSED) {
      this.fsm.transition(snap.state);
    }

    if (Array.isArray(snap.events)) {
      for (const ev of snap.events) {
        switch (ev.t) {
          case 'countdown':
            this._handleCountdownTick(ev.val);
            break;
          case 'overtime':
            this._handleOvertimeStart();
            break;
          case 'goal':
            this._handleGoalScored(ev.info);
            break;
          case 'matchEnd': {
            const mvpEntry = this.carEntries.find((e) => e.id === ev.summary?.mvpId) ?? this.playerEntry;
            this._focusWinnerCar = mvpEntry?.car ?? null;
            this.hud?.setCallout('');
            this.hud?.menus.showMatchSummary(ev.summary, this._playerTeam, {
              isMultiplayer: true,
              hasParty: Boolean(this._mpMatchInfo?.partyCode),
            });
            this.audio?.playGoalHorn();
            break;
          }
          case 'feed':
            if (ev.ev?.label) this.hud?.pushFeedEvent(ev.ev.label, ev.ev.team);
            break;
          case 'boost': {
            const entry = this.carEntries.find((e) => e.id === ev.carId);
            if (entry === this.playerEntry) this.audio?.playBoostPickup(Boolean(ev.large));
            if (ev.p) {
              this.particles?.burst(
                { x: ev.p[0], y: ev.p[1], z: ev.p[2] },
                { count: 10, speed: 6.5, color: '#ffc94d', life: 0.32, startScale: 0.45, gravity: 2 },
              );
            }
            break;
          }
          case 'hit': {
            const entry = this.carEntries.find((e) => e.id === ev.carId);
            const isDodge = Boolean(ev.dodge);
            this.ball?.triggerImpactFlash(isDodge ? 1.45 : ev.s);
            if (entry === this.playerEntry || isDodge) this.chaseCamera?.addShake(isDodge ? 0.85 : ev.s * 0.42);
            this.audio?.playImpact(isDodge ? 1.0 : ev.s);
            if (ev.p) {
              this.particles?.burst(
                { x: ev.p[0], y: ev.p[1], z: ev.p[2] },
                {
                  count: Math.round((isDodge ? 26 : 12) * this.quality.particleScale),
                  speed: isDodge ? 18 : 9 + ev.s * 6,
                  color: isDodge ? (entry?.car.accentColor || '#00e5ff') : '#ffe08a',
                  life: isDodge ? 0.44 : 0.32,
                  startScale: isDodge ? 0.72 : 0.45,
                  gravity: -5,
                },
              );
            }
            if (isDodge) {
              this._powerShotActive = true;
              this.ballTrail?.setColor(entry?.car.accentColor || '#00e5ff');
              if (entry === this.playerEntry) this._showCallout('POWER SHOT!', entry.car.team, 0.85);
            } else if (this._powerShotActive) {
              this._powerShotActive = false;
              this.ballTrail?.setColor('#ffb238');
            }
            break;
          }
          case 'jump':
            if (ev.carId === this.playerEntry?.id) {
              this.audio?.playJump();
              const p = this.playerEntry.car.currState.position;
              this.smoke?.emit({
                x: p.x, y: Math.max(0.25, p.y - 0.35), z: p.z,
                startSize: 1.4, endSize: 3.6, life: 0.45, maxAlpha: 0.38, color: '#d8f0fc',
              });
            }
            break;
          case 'flip':
            if (ev.carId === this.playerEntry?.id) {
              this.chaseCamera?.addShake(0.32);
              this.audio?.playJump();
            }
            break;
          case 'land':
            if (ev.carId === this.playerEntry?.id) {
              this.audio?.playImpact(Math.min(0.6, ev.s / 22));
              this.chaseCamera?.addShake(Math.min(0.38, ev.s * 0.025));
            }
            break;
          case 'bounce':
            this.ball?.triggerImpactFlash(ev.s);
            this.audio?.playImpact(ev.s * 0.85);
            break;
          case 'kickoffReset':
            this._snapBuffer.clear();
            this.ballTrail?.clear();
            for (const entry of this.carEntries) entry.trail?.clear();
            this.supersonicTrailL?.clear();
            this.supersonicTrailR?.clear();
            this.skids?.clear();
            this.chaseCamera?.reset(this.playerCar?.mesh.quaternion);
            break;
          default:
            break;
        }
      }
    }
  }

  async _exitMultiplayerToParty() {
    this.isMultiplayer = false;
    this._mpMatchInfo = null;
    this.loop?.setTimeScale(1.0);
    this.fsm.transition(GAME_STATES.MAIN_MENU);
    this.hud?.setCallout('');
    this.hud?.setTabBoardVisible(false);
    await this._spawnShowcaseScene();
    this.mpOverlay?.open('party');
  }

  returnToParty() {
    if (this.mp?.connected) {
      this.mp.returnToParty();
    } else {
      this.returnToMainMenu();
    }
  }

  async openGarage(initialTab = null) {
    if (!this.garage || !this.fsm.transition(GAME_STATES.GARAGE)) return;
    this.clearCars();
    this.ball.mesh.visible = false;
    this.indicators.group.visible = false;
    this.stadium.group.visible = false;
    this.lighting.group.visible = false;
    this.arenaVfx.group.visible = false;
    this.goalEffects.group.visible = false;
    this.particles.group.visible = false;
    this.smoke.group.visible = false;
    this.skids.group.visible = false;
    this._savedFog = this.sceneManager.scene.fog;
    this.sceneManager.scene.fog = null;

    this.chaseCamera?.setMouseLookEnabled(false);
    this.garage.open(initialTab);
    this.hud?.setStatus('Arsenal Garage');
  }

  async closeGarage() {
    if (!this.garage || this.fsm.state !== GAME_STATES.GARAGE) return;
    this.garage.close();
    this.stadium.group.visible = true;
    this.lighting.group.visible = true;
    this.arenaVfx.group.visible = true;
    this.goalEffects.group.visible = true;
    this.particles.group.visible = true;
    this.smoke.group.visible = true;
    this.skids.group.visible = true;
    this.sceneManager.scene.fog = this._savedFog;
    this._savedFog = null;

    this.fsm.transition(GAME_STATES.MAIN_MENU);
    await this._spawnShowcaseScene();
    this.hud?.menus.refreshActiveChassis?.();
    this.hud?.setStatus('Glacial Dome Ready');
    this._pushHudUpdate();
  }

  /** Cleanly despawns ALL cars, Rapier bodies, trails, AI timers & bot nameplates (zero leaks). */
  clearCars() {
    for (const entry of this.carEntries) {
      entry.trail?.dispose();
      entry.car?.dispose();
    }
    this.carEntries = [];
    this.playerEntry = null;
    this._activeBotControls.clear();
    this.teamAI?.clearBots();
    this.hud?.clearNameplates();
    this.supersonicTrailL?.clear();
    this.supersonicTrailR?.clear();
    this.ballTrail?.clear();
    this.skids?.clear();
  }

  async _spawnShowcaseScene() {
    this.clearCars();
    this.ball?.reset(PHYSICS_CONFIG.spawns.ball);
    this.ball.mesh.visible = false;
    this.indicators.group.visible = false;

    const accent = this._accentPreset.hex;
    const team = this._playerTeam;
    this.playerEntry = await this.spawnCar({
      id: 'car-player',
      name: 'PLAYER',
      team,
      isBot: false,
      accentColor: accent,
      spawn: getShowcaseSpawn(),
    });
    this.playerEntry.car.mesh.visible = true;
    this.chaseCamera.setMouseLookEnabled(false);
    this.camera.setOrbitEnabled(false);
  }

  async launchMatch({ mode = '1v1', difficulty = 'pro', durationSeconds = 180, team = 'blue', accentId } = {}) {
    if (!this.physics || !this.match) return;
    if (this.isMultiplayer) {
      this.mp?.leaveMatch();
      this.isMultiplayer = false;
      this._mpMatchInfo = null;
    }
    if (isMobileDevice()) {
      this.orientation?.requestLandscapeFullscreen();
    }
    this.audio?.unlock();

    this._playerTeam = team === 'orange' ? 'orange' : 'blue';
    if (accentId) this._accentPreset = this.save.getAccentPreset(accentId);
    this.save.updateSettings({
      lastMode: mode,
      lastDifficulty: difficulty,
      lastDuration: durationSeconds,
      preferredTeam: this._playerTeam,
      accentId: this._accentPreset.id,
    });

    this.teamAI.setDifficulty(difficulty);
    this._botSpawnCounter = 0;
    this.clearCars();
    this.ball.mesh.visible = true;
    this.indicators.group.visible = true;

    const enemyTeam = this._playerTeam === 'blue' ? 'orange' : 'blue';
    const enemyAccent = enemyTeam === 'blue' ? CONFIG.vehicleAssets.playerAccent : CONFIG.vehicleAssets.opponentAccent;
    const allyAccent = this._playerTeam === 'blue' ? CONFIG.vehicleAssets.playerAccent : CONFIG.vehicleAssets.opponentAccent;
    const defaultSpawn = getShowcaseSpawn();

    const rosterDefs = [
      { id: 'car-player', name: this.save.settings.playerName || 'PLAYER', team: this._playerTeam, isBot: false, accentColor: this._accentPreset.hex, carId: this.save.selectedCarId },
    ];
    if (mode === '1v1') {
      rosterDefs.push({ id: 'car-bot-0', name: BOT_NAMES[0], team: enemyTeam, isBot: true, accentColor: enemyAccent, carId: BOT_CAR_POOL[0] });
    } else if (mode === '2v2') {
      rosterDefs.push({ id: 'car-ally-0', name: BOT_NAMES[1], team: this._playerTeam, isBot: true, accentColor: allyAccent, carId: BOT_CAR_POOL[1] });
      rosterDefs.push({ id: 'car-bot-0', name: BOT_NAMES[0], team: enemyTeam, isBot: true, accentColor: enemyAccent, carId: BOT_CAR_POOL[2] });
      rosterDefs.push({ id: 'car-bot-1', name: BOT_NAMES[2], team: enemyTeam, isBot: true, accentColor: enemyAccent, carId: BOT_CAR_POOL[3] });
    }

    const durLbl = `${Math.floor(durationSeconds / 60)}:${String(durationSeconds % 60).padStart(2, '0')}`;
    const modeTag =
      mode === 'freeplay'
        ? 'FREEPLAY // OPEN PITCH • ∞ BOOST'
        : `${mode.toUpperCase()} ${mode === '2v2' ? 'DOUBLES' : 'DUEL'} // ${this.teamAI.difficulty.label.toUpperCase()} BOTS • ${durLbl}`;
    this.matchLoader?.show({
      modeLabel: modeTag,
      blue: rosterDefs.filter((r) => r.team === 'blue'),
      orange: rosterDefs.filter((r) => r.team === 'orange'),
      status: 'LOADING ARENA SHADERS...',
    });

    for (let i = 0; i < rosterDefs.length; i++) {
      const def = rosterDefs[i];
      this.matchLoader?.setProgress(
        24 + Math.round(((i + 1) / rosterDefs.length) * 64),
        `PREPARING ${def.name}...`,
      );
      const entry = await this.spawnCar({ ...def, spawn: defaultSpawn, forceTeamColors: mode === '2v2' });
      if (!def.isBot) this.playerEntry = entry;
    }

    this._lastMatchOpts = { mode, difficulty, durationSeconds, team: this._playerTeam, accentId: this._accentPreset.id };
    this.stadium?.updateScoreboard(0, 0);
    this.loop?.setTimeScale(1.0);
    this.match.beginMatch({
      mode,
      durationSeconds,
      cars: this.carEntries.map((e) => e.car),
    });
    this.setCameraMode('chase');
    this.hud?.setStatus(mode === 'freeplay' ? 'Freeplay' : `${mode.toUpperCase()} vs ${this.teamAI.difficulty.label}`);
    this._pushHudUpdate();
    await this.matchLoader?.hide({ minDurationMs: 620 });
  }

  restartCurrentMatch() {
    if (this._lastMatchOpts) {
      this.launchMatch(this._lastMatchOpts);
    }
  }

  async returnToMainMenu() {
    this.loop?.setTimeScale(1.0);
    if (this.isMultiplayer) {
      this.mp?.leaveMatch();
      this.isMultiplayer = false;
      this._mpMatchInfo = null;
      this.fsm.transition(GAME_STATES.MAIN_MENU);
    } else {
      this.match?.returnToMenu();
    }
    this.hud?.setCallout('');
    this.hud?.setTabBoardVisible(false);
    await this._spawnShowcaseScene();
    this.hud?.menus.refreshCareerStats();
    this._pushHudUpdate();
  }

  togglePause(force = null) {
    if (this.fsm.state === GAME_STATES.PAUSED && force !== true) {
      this.fsm.resumeFromPause();
      return;
    }
    if (force !== false && this.fsm.canPause) {
      this.fsm.transition(GAME_STATES.PAUSED);
    }
  }

  _onStateChange(state) {
    this.hud?.setGameState(state, this.match?.isFreeplay ?? false);
    const inActiveMatch =
      state === GAME_STATES.PLAYING ||
      state === GAME_STATES.PRE_KICKOFF ||
      state === GAME_STATES.OVERTIME;
    this.orientation?.setMatchActive(inActiveMatch);
    this.touchControls?.setGameplayActive(inActiveMatch);
    this.chaseCamera?.setMouseLookEnabled(
      state !== GAME_STATES.MAIN_MENU &&
        state !== GAME_STATES.GARAGE &&
        state !== GAME_STATES.PAUSED &&
        this._cameraMode === 'chase',
    );
    if (state !== GAME_STATES.PLAYING && state !== GAME_STATES.OVERTIME) {
      this._tabPinned = false;
    }

    if (state === GAME_STATES.PAUSED) {
      if (!this.isMultiplayer) this.loop?.setTimeScale(0);
      this.hud?.menus.syncSettingsUI();
    } else if (state === GAME_STATES.GOAL_SCORED) {
      if (!this.isMultiplayer) this.loop?.setTimeScale(0.28);
    } else if (state === GAME_STATES.MATCH_END) {
      if (!this.isMultiplayer) this.loop?.setTimeScale(0.32);
    } else {
      this.loop?.setTimeScale(1.0);
    }
  }

  _applyAccentPreset(preset) {
    this._accentPreset = preset;
    this.save.updateCarLoadout(this.save.selectedCarId, { accentColor: preset.hex });
    if (this.playerEntry) {
      this.playerEntry.car.setAccentColor(preset.hex);
      this.playerEntry.trail?.setColor(preset.hex);
    }
  }

  async _previewShowcaseTeam(team) {
    this._playerTeam = team;
    if (this.fsm.state === GAME_STATES.MAIN_MENU) {
      await this._spawnShowcaseScene();
    }
  }

  _getPlayerControls() {
    const base = this.input ? this.input.getSnapshot() : {};
    const car = this.playerCar;
    const ctx = {
      carQuat: car?.currState?.rotation ?? car?.mesh?.quaternion ?? null,
      carGrounded: Boolean(car?.grounded),
      carSpeed: car?.currState?.speed ?? 0,
      cameraYaw: this.chaseCamera?.viewYaw ?? Math.PI,
    };

    // Unified camera-relative 360° directional steering for BOTH fixed mobile joystick & keyboard (WASD/Arrows).
    const joy = this.touchControls?.getJoystickVector?.() ?? { x: 0, y: 0 };
    const merged = this.touchControls?.isBoosting?.() ? { ...base, boost: true } : base;
    if (Math.hypot(joy.x, joy.y) > 0.01) {
      return applyCameraRelativeSteering(joy.x, joy.y, merged, ctx);
    }
    const kbX = (merged.steerRight ? 1 : 0) - (merged.steerLeft ? 1 : 0);
    const kbY = (merged.accelerate ? 1 : 0) - (merged.brake ? 1 : 0);
    if (kbX !== 0 || kbY !== 0) {
      const len = Math.hypot(kbX, kbY);
      return applyCameraRelativeSteering(kbX / len, kbY / len, merged, ctx);
    }
    return merged;
  }

  _applySettings(patch) {
    if (patch.quality) {
      this.quality = tuneQualityForMobile(getQualityPreset(patch.quality));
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
    }
    if (patch.volume !== undefined) this.audio?.setVolume(patch.volume);
    if (patch.muted !== undefined) this.audio?.setMuted(patch.muted);
    if (patch.cameraFov !== undefined && this.chaseCamera) {
      this.chaseCamera.baseFov = patch.cameraFov;
      this.chaseCamera._currentFov = patch.cameraFov;
      this.camera.getCamera().fov = patch.cameraFov;
      this.camera.getCamera().updateProjectionMatrix();
    }
    if (patch.mouseSensitivity !== undefined) {
      this.chaseCamera?.setSensitivity(patch.mouseSensitivity);
    }
    if (
      patch.touchControls !== undefined ||
      patch.touchOpacity !== undefined ||
      patch.touchScale !== undefined
    ) {
      this.touchControls?.setConfig({
        mode: this.save.settings.touchControls ?? 'auto',
        opacity: this.save.settings.touchOpacity ?? 0.9,
        scale: this.save.settings.touchScale ?? 1.0,
      });
    }
    if (patch.showTelemetry !== undefined) {
      this.hud?.setTelemetryVisible(patch.showTelemetry);
    }
    this.hud?.menus.syncSettingsUI();
  }

  cycleQuality() {
    const idx = QUALITY_ORDER.indexOf(this.quality.id);
    const nextId = QUALITY_ORDER[(idx + 1) % QUALITY_ORDER.length];
    this.save.updateSettings({ quality: nextId });
    this._applySettings({ quality: nextId });
    this._pushHudUpdate();
  }

  setCameraMode(mode) {
    if (!CAMERA_MODES.includes(mode)) return;
    this._cameraMode = mode;
    this.camera?.setOrbitEnabled(mode === 'orbit');
    if (mode === 'overview') this.camera?.setPose(CONFIG.camera.overviewPosition, CONFIG.camera.overviewTarget);
    if (mode === 'orbit') this.camera?.setPose(CONFIG.camera.orbitPosition, CONFIG.camera.orbitTarget);
    if (this.chaseCamera) {
      this.chaseCamera.setMouseLookEnabled(this.fsm.isInMatch && this.fsm.state !== GAME_STATES.PAUSED && mode === 'chase');
      this.chaseCamera.reset(this.playerCar?.mesh.quaternion);
    }
    this._pushHudUpdate();
  }

  cycleCameraMode() {
    const idx = CAMERA_MODES.indexOf(this._cameraMode);
    this.setCameraMode(CAMERA_MODES[(idx + 1) % CAMERA_MODES.length]);
  }

  toggleBallCam() {
    // Ball Cam / Car Cam removed — V now smoothly recenters the mouse camera behind the car
    this.chaseCamera?.recenterBehindCar(this.playerCar?.mesh.quaternion);
    this._pushHudUpdate();
  }

  triggerGoalExplosion(end) {
    this.goalEffects?.trigger(end);
    this.chaseCamera?.addShake(1.05);

    const zGoal = end * (PHYSICS_CONFIG.arena.length * 0.5);
    const blastOrigin = { x: 0, y: 3.5, z: zGoal - end * 1.2 };
    this._goalCamOrigin.set(blastOrigin.x, 3.8, blastOrigin.z);
    this._goalCamAngle = end > 0 ? 0.55 : Math.PI + 0.55;

    for (const color of [end > 0 ? '#ff7d3b' : '#4eb2ff', '#ffffff', '#ffd23f', '#45e0ff']) {
      this.particles?.burst(blastOrigin, {
        count: Math.round(28 * this.quality.particleScale),
        speed: 22, color, life: 1.5, startScale: 0.72, gravity: -9,
      });
    }
    this.arenaVfx?.goal(end);

    for (const entry of this.carEntries) {
      if (!entry.car.rigidBody) continue;
      const p = entry.car.currState.position;
      const dx = p.x - blastOrigin.x;
      const dy = p.y - blastOrigin.y + 1.8;
      const dz = p.z - blastOrigin.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < PHYSICS_CONFIG.match.goalBlastRadius && dist > 0.1) {
        const falloff = 1 - dist / PHYSICS_CONFIG.match.goalBlastRadius;
        const mass = entry.car.rigidBody.mass();
        const impulse = PHYSICS_CONFIG.match.goalBlastForce * falloff * mass;
        entry.car.rigidBody.applyImpulse(
          { x: (dx / dist) * impulse, y: (Math.abs(dy) / dist + 0.55) * impulse, z: (dz / dist) * impulse },
          true,
        );
      }
    }
    this.audio?.playGoalHorn();
  }

  _showCallout(text, accent = 'amber', duration = 1.1, sub = '') {
    this.hud?.setCallout(text, accent, sub);
    this._calloutTimer = duration;
  }

  _handleCountdownTick(val) {
    if (val > 0) {
      this._showCallout(String(val), 'amber', 0.95);
      this.audio?.playCountdownBeep(false);
    } else {
      this._showCallout('GO!', 'blue', 0.85);
      this.audio?.playCountdownBeep(true);
    }
  }

  _handleOvertimeStart() {
    this._showCallout('OVERTIME', 'amber', 2.4, 'NEXT GOAL WINS');
    this.audio?.playGoalHorn();
  }

  _handleGoalScored(info) {
    this.triggerGoalExplosion(info.end);
    if (!info.freeplay) {
      this.stadium?.updateScoreboard(info.scores.blue, info.scores.orange);
      const sub = `${info.scorerName} • ${info.speedKmh} km/h`;
      this._showCallout(
        info.scoringTeam === 'blue' ? 'BLUE SCORES!' : 'ORANGE SCORES!',
        info.scoringTeam,
        2.7,
        sub,
      );
    }
    this._pushHudUpdate();
  }

  _handleMatchEnd(summary) {
    const pStat = summary.rows.find((r) => !r.isBot);
    this.save.recordMatchResult({
      won: summary.winner === this._playerTeam,
      goals: pStat?.goals ?? 0,
      assists: pStat?.assists ?? 0,
      saves: pStat?.saves ?? 0,
      shots: pStat?.shots ?? 0,
      fastestGoalKmh: summary.fastestGoalKmh,
    });
    const mvpEntry = this.carEntries.find((e) => e.id === summary.mvpId) ?? this.playerEntry;
    this._focusWinnerCar = mvpEntry?.car ?? null;
    this.hud?.setCallout('');
    this.hud?.menus.showMatchSummary(summary, this._playerTeam);
    this.audio?.playGoalHorn();
  }

  _handleBoostCollected(pad, vehicleId, amount) {
    const entry = this.carEntries.find((e) => e.id === vehicleId);
    if (!entry) return false;
    const consumed = entry.car.addBoost(amount);
    if (consumed) {
      if (!entry.car.isBot) this.audio?.playBoostPickup(pad.type === 'large');
      this.particles?.burst(
        { x: pad.position.x, y: 0.7, z: pad.position.z },
        { count: 10, speed: 6.5, color: '#ffc94d', life: 0.32, startScale: 0.45, gravity: 2 },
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
    const entry = this.carEntries.find((e) => e.id === carId);
    if (!entry) return;
    const isPlayerHit = !entry.car.isBot;
    const isDodgeHit = Boolean(entry.controller.isDodgeHitActive);

    const ballPos = this.ball?.currState.position;
    const ballVel = this.ball?.currState.linearVelocity;
    const ballSpeed = this.ball?.currState.speed ?? 0;
    const strength = Math.min(1.0, Math.max(0.25, ballSpeed / 30));

    if (this.match && this.fsm.isInMatch && !this.match.isFreeplay && this.fsm.state !== GAME_STATES.GOAL_SCORED) {
      this.match.recordBallTouch(entry.id, entry.car.team);
      if (ballPos && ballVel) {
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
    }

    this.ball?.triggerImpactFlash(isDodgeHit ? 1.45 : strength);
    if (isDodgeHit || strength > 0.75) this.loop?.hitStop(0.04);
    if (isPlayerHit || isDodgeHit) this.chaseCamera?.addShake(isDodgeHit ? 0.85 : strength * 0.42);
    this.audio?.playImpact(isDodgeHit ? 1.0 : strength);

    if (this.ball) {
      this.particles?.burst(this.ball.currState.position, {
        count: Math.round((isDodgeHit ? 28 : 12) * this.quality.particleScale),
        speed: isDodgeHit ? 19 : 9 + strength * 6,
        color: isDodgeHit ? entry.car.accentColor : '#ffe08a',
        life: isDodgeHit ? 0.45 : 0.32,
        startScale: isDodgeHit ? 0.74 : 0.45,
        gravity: -5,
      });
    }

    if (isDodgeHit) {
      this._powerShotActive = true;
      this.ballTrail?.setColor(entry.car.accentColor);
      if (isPlayerHit) this._showCallout('POWER SHOT!', entry.car.team, 0.85);
    } else if (this._powerShotActive) {
      this._powerShotActive = false;
      this.ballTrail?.setColor('#ffb238');
    }
  }

  _resetEntitiesForKickoff(kickoffIndex) {
    this.ball?.reset(PHYSICS_CONFIG.spawns.ball);
    const formation = getKickoffFormation(
      this.match.mode,
      kickoffIndex,
      this.carEntries.map((e) => e.car),
    );
    for (const entry of this.carEntries) {
      const sp = formation.get(entry.id) ?? getShowcaseSpawn();
      entry.car.reset(sp, true);
      if (this.match.isFreeplay) entry.car.boost = 100;
      entry.controller.reset();
      entry.trail?.clear();
    }
    this.ballTrail?.clear();
    this.supersonicTrailL?.clear();
    this.supersonicTrailR?.clear();
    this.skids?.clear();
    this.teamAI?.reset();
    this._prevBallSpeed = 0;
    this._prevBallVelZ = 0;
    this._powerShotActive = false;
    this._wasSupersonic = false;
    this._trailFast = false;
    this._aberration = 0;
    this.renderer?.postProcessing?.setAberration(0);
    this.chaseCamera?.reset(this.playerCar?.mesh.quaternion);
  }

  _fixedUpdate(fixedDt) {
    const state = this.fsm.state;
    if (state === GAME_STATES.MAIN_MENU || state === GAME_STATES.GARAGE) return;

    if (this.isMultiplayer) {
      this._mpInputAccum += fixedDt;
      if (this._mpInputAccum >= 1 / 30) {
        this._mpInputAccum = 0;
        const ctrl =
          state === GAME_STATES.PAUSED || this.fsm.isDrivingLocked ? {} : this._getPlayerControls();
        this.mp?.sendInput(ctrl, this._mpJumpSeq);
      }
      return;
    }

    if (state === GAME_STATES.PAUSED) return;

    const locked = this.fsm.isDrivingLocked;
    const isFreeplay = this.match.isFreeplay;
    const playerControls = locked ? {} : this._getPlayerControls();

    // Freeplay infinite boost
    if (isFreeplay && this.playerEntry) {
      this.playerEntry.car.boost = 100;
    }

    const botControlsMap = this.teamAI.updateAll(fixedDt, this.carEntries, this.ball.currState, {
      kickoffActive: locked || state === GAME_STATES.GOAL_SCORED,
      activeBoostPads: this.match.getActiveBoostPadIds(),
    });
    this._activeBotControls = botControlsMap;

    this.ball.capturePrevState();
    for (const entry of this.carEntries) {
      entry.car.capturePrevState();
      const ctrl = entry.car.isBot ? (botControlsMap.get(entry.id) ?? {}) : playerControls;
      entry.controls = ctrl;
      entry.controller.fixedUpdate(fixedDt, ctrl);
    }

    this.physics.step();
    this.ball.captureCurrState();
    for (const entry of this.carEntries) entry.car.captureCurrState();

    const pCar = this.playerCar;
    if (pCar?.justJumped) {
      this.audio?.playJump();
      this.smoke?.emit({
        x: pCar.currState.position.x, y: Math.max(0.25, pCar.currState.position.y - 0.35), z: pCar.currState.position.z,
        startSize: 1.4, endSize: 3.6, life: 0.45, maxAlpha: 0.38, color: '#d8f0fc',
      });
    }
    if (pCar?.justFlipped) {
      this.chaseCamera?.addShake(0.32);
      this.audio?.playJump();
      this.particles?.burst(pCar.currState.position, {
        count: Math.round(14 * this.quality.particleScale), speed: 8, color: this._accentPreset.hex, life: 0.32, startScale: 0.55, gravity: 0,
      });
    }
    if (pCar?.justLanded && pCar.landingSpeed > 3.0) {
      this.audio?.playImpact(Math.min(0.6, pCar.landingSpeed / 22));
      this.chaseCamera?.addShake(Math.min(0.38, pCar.landingSpeed * 0.025));
      for (const c of pCar.wheelContacts) {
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
      this.chaseCamera?.addShake(strength * 0.2);
    }
    this._prevBallSpeed = ballSpeed;
    this._prevBallVelZ = this.ball.currState.linearVelocity.z;

    this.match.processSensorEvents(
      (contact) => this._handlePhysicsContact(contact),
      () => this.ball?.currState.speed ?? 0,
    );
    this.match.fixedUpdate(fixedDt, this.ball.currState.position);
  }

  _update(dt) {
    this._lastFrameDt = dt;
    this._elapsed += dt;
    if (this._shotCooldown > 0) this._shotCooldown = Math.max(0, this._shotCooldown - dt);
    if (this._saveCooldown > 0) this._saveCooldown = Math.max(0, this._saveCooldown - dt);

    if (this.fsm.state === GAME_STATES.GARAGE) {
      if (this.input.wasActionJustPressed('pause')) {
        this.closeGarage();
      }
      this.input.clearTransitions();
      this.garage?.update(dt);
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
      return;
    }

    // One-shot & hotkeys
    if (this.fsm.state === GAME_STATES.MAIN_MENU) {
      if (this.input.wasActionJustPressed('quickPlay')) {
        this.launchMatch(this.hud.menus.draft);
      } else if (this.input.wasActionJustPressed('freeplayGoal')) {
        this.openGarage('paint');
      }
    } else {
      if (this.input.wasActionJustPressed('pause')) this.togglePause();
      if (this.input.wasActionJustPressed('toggleDiag')) {
        const next = !this.save.settings.showTelemetry;
        this.save.updateSettings({ showTelemetry: next });
        this.hud?.setTelemetryVisible(next);
        this.hud?.menus.syncSettingsUI();
      }
      if (!this.fsm.isDrivingLocked && this.input.wasActionJustPressed('jump')) {
        if (this.isMultiplayer) {
          this._mpJumpSeq += 1;
          this.mp?.sendInput(this._getPlayerControls(), this._mpJumpSeq);
        } else {
          this.playerController?.queueJumpPress();
        }
      }
      if (this.input.wasActionJustPressed('toggleCamera')) this.cycleCameraMode();
      if (this.input.wasActionJustPressed('toggleBallCam')) {
        this.toggleBallCam();
      }
      if (this.input.wasActionJustPressed('cycleQuality')) this.cycleQuality();
      if (this.input.wasActionJustPressed('toggleMute')) {
        const muted = !this.save.settings.muted;
        this.save.updateSettings({ muted });
        this._applySettings({ muted });
      }
      if (this.match.isFreeplay && this.fsm.state !== GAME_STATES.PAUSED) {
        if (this.input.wasActionJustPressed('resetMatch')) this._resetEntitiesForKickoff(0);
        if (this.input.wasActionJustPressed('freeplayPass')) this._freeplayPassToCar();
        if (this.input.wasActionJustPressed('freeplayGoal')) this._freeplayPlaceAtGoal();
      }
    }
    this.input.clearTransitions();

    // Hold TAB (desktop) or tap STATS button (mobile) live scoreboard
    const showTab =
      this.fsm.isInMatch &&
      this.fsm.state !== GAME_STATES.MAIN_MENU &&
      this.fsm.state !== GAME_STATES.MATCH_END &&
      (this._tabPinned || this.input.isActionDown('scoreboard'));
    this.hud?.setTabBoardVisible(
      showTab,
      showTab ? (this.isMultiplayer ? this._mpStats : this.match.getRosterStats()) : [],
    );
    this.touchControls?.updateHud({
      boost: this.playerCar?.boost ?? 100,
      dodgeReady: this.isMultiplayer ? true : Boolean(this.playerController?.dodgeAvailable),
    });

    if (this._calloutTimer > 0 && this.fsm.state !== GAME_STATES.MATCH_END) {
      this._calloutTimer -= dt;
      if (this._calloutTimer <= 0) this.hud?.setCallout('');
    }

    const pCar = this.playerCar;
    const cam = this.camera.getCamera();
    const camPos = cam.position;

    // Ice spray, frost plumes, carved tracks & exhaust embers for active cars
    if (this.fsm.isInMatch && this.fsm.state !== GAME_STATES.PAUSED) {
      for (const entry of this.carEntries) {
        const car = entry.car;
        if (car.isBoosting && Math.random() < this.quality.particleScale) {
          for (const ep of car.exhaustPositions) {
            this._rearVec.copy(ep).applyQuaternion(car.mesh.quaternion).add(car.mesh.position);
            this.particles?.emit({
              x: this._rearVec.x, y: this._rearVec.y, z: this._rearVec.z,
              vx: (Math.random() - 0.5) * 2.0, vy: (Math.random() - 0.5) * 1.1, vz: (Math.random() - 0.5) * 2.0,
              color: Math.random() > 0.35 ? '#ff9d24' : '#ffe899',
              life: 0.22, startScale: 0.45, endScale: 0.04,
            });
          }
        }
        this._tmpVec.set(0, 0.05, -2.3).applyQuaternion(car.mesh.quaternion).add(car.mesh.position);
        const fast = car.currState.speed >= PHYSICS_CONFIG.vehicle.supersonicSpeed;
        entry.trail?.update(this._tmpVec, camPos, {
          active: car.isBoosting || entry.controller.state === 'dodging' || fast,
          widthScale: fast ? 1.3 : 1.0,
          opacityScale: car.isBoosting || fast ? 0.95 : 0.5,
        });
      }

      if (pCar && pCar.grounded) {
        const slip = pCar.lateralSlip;
        const drifting = slip > 3.6 || (pCar.isHandbraking && pCar.currState.speed > 4.5);
        if (drifting) {
          this._smokeEmitTimer += dt;
          this._skidEmitTimer += dt;
          if (this._smokeEmitTimer >= (slip > 10 ? 0.025 : 0.048)) {
            this._smokeEmitTimer = 0;
            for (let i = slip > 12 ? 0 : 2; i < 4; i++) {
              const c = pCar.wheelContacts[i];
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
            this._fwdVec.set(0, 0, 1).applyQuaternion(pCar.mesh.quaternion);
            for (let i = 2; i < 4; i++) {
              if (pCar.wheelContacts[i]) this.skids?.stamp(pCar.wheelContacts[i], this._fwdVec);
            }
          }
        }
        if ((slip > 3.6 || (pCar.isHandbraking && pCar.currState.speed > 5)) && Math.random() < 0.55 * this.quality.particleScale) {
          const crystalColor = Math.random() > 0.35 ? '#e4f7ff' : '#8ce2ff';
          for (let i = 2; i < 4; i++) {
            const c = pCar.wheelContacts[i];
            if (c) this.particles?.burst({ x: c.x, y: c.y + 0.16, z: c.z }, { count: 2, speed: 6, color: crystalColor, life: 0.42, startScale: 0.22, gravity: -14 });
          }
        }
      }

      if (pCar) {
        const speed = pCar.currState.speed;
        const fast = speed >= PHYSICS_CONFIG.vehicle.supersonicSpeed;
        if (fast && !this._wasSupersonic) {
          this.chaseCamera?.addShake(0.28);
          this.particles?.burst(pCar.mesh.position, { count: 16, speed: 12, color: '#cfe8ff', life: 0.3, startScale: 0.5 });
        }
        this._wasSupersonic = fast;
        this.hud?.setSupersonicIntensity(fast ? 0.92 : speed > 28 ? ((speed - 28) / 11) * 0.48 : 0);
        if (fast !== this._trailFast) {
          this._trailFast = fast;
          this.playerEntry?.trail?.setColor(fast ? '#c86bff' : pCar.accentColor);
        }
        this._aberration = THREE.MathUtils.damp(this._aberration, fast ? 0.0022 : 0, 5, dt);
        this.renderer.postProcessing?.setAberration(this._aberration);

        this._wheelLVec.set(-0.96, -0.35, -1.4).applyQuaternion(pCar.mesh.quaternion).add(pCar.mesh.position);
        this._wheelRVec.set(0.96, -0.35, -1.4).applyQuaternion(pCar.mesh.quaternion).add(pCar.mesh.position);
        this.supersonicTrailL?.update(this._wheelLVec, camPos, { active: fast });
        this.supersonicTrailR?.update(this._wheelRVec, camPos, { active: fast });
      }

      if (this.ball && this.ballTrail) {
        const bSpd = this.ball.currState.speed;
        const ratio = Math.min(1, Math.max(0, (bSpd - 11.5) / 28));
        this.ballTrail.update(this.ball.mesh.position, camPos, {
          active: bSpd > 11.5,
          widthScale: 0.65 + ratio * 0.72,
          opacityScale: 0.25 + ratio * 0.75,
        });
      }

      this.indicators?.update(this.ball.mesh.position, this.carEntries.map((e) => e.car), null, dt, this._elapsed);
      this.audio?.updateVehicle({
        speed: pCar?.currState.speed ?? 0,
        isBoosting: pCar?.isBoosting ?? false,
        lateralSlip: pCar?.lateralSlip ?? 0,
        grounded: pCar?.grounded ?? false,
      });
    } else if (this.fsm.state === GAME_STATES.MAIN_MENU) {
      this.hud?.setSupersonicIntensity(0);
    }

    this.arenaVfx?.update(dt, this.ball.mesh, this.carEntries.map((e) => e.car.mesh));
    this.stadium.update(dt);
    this.lighting.update(dt);
    this.goalEffects.update(dt);
    this.particles.update(dt);
    this.smoke.update(dt);
    this.skids.update(dt);

    // Main-menu showcase orbit updates here; gameplay chase camera & overlays update in _render()
    // right after syncVisual(alpha) so camera, car, ball & nameplates stay locked to the exact same frame!
    if (this.fsm.state === GAME_STATES.MAIN_MENU) {
      this._menuAngle += dt * 0.2;
      const dist = 7.4;
      const cx = Math.sin(this._menuAngle) * dist;
      const cz = Math.cos(this._menuAngle) * dist;
      cam.position.set(cx + 1.5, 2.25 + Math.sin(this._menuAngle * 0.8) * 0.28, cz);
      cam.up.set(0, 1, 0);
      cam.lookAt(1.35, 0.78, 0);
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

  _updateMatchCameraAndOverlays(dt) {
    const st = this.fsm.state;
    if (st === GAME_STATES.MAIN_MENU || st === GAME_STATES.GARAGE) return;
    const cam = this.camera.getCamera();
    const pCar = this.playerCar;

    if (st === GAME_STATES.GOAL_SCORED) {
      this._goalCamAngle += dt * 0.42;
      const r = 24;
      this._tmpVec.set(
        this._goalCamOrigin.x + Math.sin(this._goalCamAngle) * r,
        8.5,
        this._goalCamOrigin.z * 0.72 + Math.cos(this._goalCamAngle) * r * 0.55,
      );
      cam.position.lerp(this._tmpVec, 1 - Math.exp(-3.5 * dt));
      cam.up.set(0, 1, 0);
      cam.lookAt(this._goalCamOrigin);
    } else if (st === GAME_STATES.MATCH_END && this._focusWinnerCar) {
      this._endOrbitAngle += dt * 0.55;
      const wp = this._focusWinnerCar.mesh.position;
      cam.position.set(wp.x + Math.sin(this._endOrbitAngle) * 10.5, wp.y + 3.6, wp.z + Math.cos(this._endOrbitAngle) * 10.5);
      cam.up.set(0, 1, 0);
      cam.lookAt(wp.x, wp.y + 0.8, wp.z);
    } else if (this._cameraMode === 'chase' && this.chaseCamera && pCar) {
      this.chaseCamera.update(
        dt, pCar.mesh.position, pCar.mesh.quaternion, this.ball.mesh.position, PHYSICS_CONFIG.arena,
        {
          speed: pCar.currState.speed,
          isBoosting: pCar.isBoosting,
          isFlipping: this.playerController?.state === 'dodging' || this.playerController?.state === 'recovering',
          velocity: pCar.currState.linearVelocity,
        },
      );
    } else {
      this.camera.update(dt);
    }

    if (this.fsm.isInMatch && st !== GAME_STATES.MATCH_END) {
      const { width, height } = this.resizeManager.size;
      this.hud?.updateNameplates(
        this.carEntries.map((e) => e.car),
        cam,
        width,
        height,
        this._projVec,
        this.playerEntry?.id ?? null,
        this.isMultiplayer,
      );
      this.hud?.updateBallArrow(st !== GAME_STATES.GOAL_SCORED, this.ball.mesh.position, cam, width, height, this._projVec);
    }
  }

  _freeplayPassToCar() {
    if (!this.playerCar || !this.ball) return;
    const p = this.playerCar.currState.position;
    const b = this.ball.currState.position;
    const dx = p.x - b.x;
    const dz = p.z - b.z;
    const d = Math.hypot(dx, dz) || 1;
    this.physics.resetBody(this.ball.rigidBody, {
      position: { x: b.x, y: Math.max(2.2, b.y), z: b.z },
      linearVelocity: { x: (dx / d) * 18, y: 9.5, z: (dz / d) * 18 },
      angularVelocity: { x: 0, y: 0, z: 0 },
    });
  }

  _freeplayPlaceAtGoal() {
    if (!this.ball) return;
    const enemyGoalZ = this._playerTeam === 'blue' ? -36 : 36;
    this.physics.resetBody(this.ball.rigidBody, {
      position: { x: 0, y: 2.4, z: enemyGoalZ },
      linearVelocity: { x: 0, y: 1.5, z: 0 },
      angularVelocity: { x: 0, y: 0, z: 0 },
    });
  }

  _render(alpha) {
    if (this.fsm.state === GAME_STATES.GARAGE) {
      this.renderer.render(this.sceneManager.scene, this.camera.getCamera());
      return;
    }
    const visualDt = Math.min(0.05, Math.max(0.001, this._lastFrameDt || PHYSICS_CONFIG.fixedTimeStep));
    if (this.isMultiplayer) {
      const sampled = this._snapBuffer.sample(performance.now());
      if (sampled) {
        if (sampled.ball && this.ball) this.ball.applyNetworkState(sampled.ball, true);
        if (Array.isArray(sampled.cars)) {
          for (const cs of sampled.cars) {
            const entry = this.carEntries.find((e) => e.id === cs.id);
            entry?.car.applyNetworkState(cs, true);
          }
        }
      }
      const controls = !this.fsm.isDrivingLocked ? this._getPlayerControls() : {};
      if (this.ball?.mesh.visible) this.ball.syncVisual(1, visualDt);
      for (const entry of this.carEntries) {
        entry.car.syncVisual(1, visualDt, entry === this.playerEntry ? controls : {});
      }
      this._updateMatchCameraAndOverlays(visualDt);
      this.renderer.render(this.sceneManager.scene, this.camera.getCamera());
      return;
    }

    const controls = !this.fsm.isDrivingLocked ? this._getPlayerControls() : {};
    if (this.ball?.mesh.visible) this.ball.syncVisual(alpha, visualDt);
    for (const entry of this.carEntries) {
      const c = entry.car.isBot
        ? (this._activeBotControls.get(entry.id) ?? {})
        : entry === this.playerEntry ? controls : {};
      entry.car.syncVisual(alpha, visualDt, this.fsm.state === GAME_STATES.MAIN_MENU ? {} : c);
    }
    this._updateMatchCameraAndOverlays(visualDt);
    this.renderer.render(this.sceneManager.scene, this.camera.getCamera());
  }

  _pushHudUpdate() {
    if (!this.hud || !this.match) return;
    const pCar = this.playerCar;
    this.hud.update({
      fps: this._currentFps,
      scores: this.isMultiplayer ? this._mpScores : this.match.scores,
      clock: this.isMultiplayer ? this._mpClock : this.match.getFormattedClock(),
      overtime: this.isMultiplayer ? this._mpOvertime : this.match.overtime,
      boost: pCar?.boost ?? 100,
      carSpeed: pCar?.currState.speed ?? 0,
      carState: this.isMultiplayer ? (pCar?.state ?? 'grounded') : (this.playerController?.state ?? 'grounded'),
      dodgeReady: this.isMultiplayer ? true : Boolean(this.playerController?.dodgeAvailable),
      qualityLabel: this.quality.label,
      drawCalls: this.renderer?.instance.info.render.calls ?? 0,
      cameraMode:
        this._cameraMode === 'chase'
          ? this.chaseCamera?.pointerLocked ? 'Mouse POV · LOCKED' : 'Mouse POV'
          : this._cameraMode === 'overview' ? 'Overview' : 'Orbit',
    });
  }

  _handleVisibilityChange() {
    if (!document.hidden && this.loop) this.loop.resetTiming();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.initialized = false;

    document.removeEventListener('visibilitychange', this._handleVisibilityChange);
    for (const u of this._unsubscribers) u();
    this._unsubscribers.length = 0;

    this.loop?.dispose(); this.loop = null;
    this.resizeManager?.dispose(); this.resizeManager = null;
    this.input?.dispose(); this.input = null;
    this.audio?.dispose(); this.audio = null;
    this.garage?.dispose(); this.garage = null;
    this.touchControls?.dispose(); this.touchControls = null;
    this.orientation?.dispose(); this.orientation = null;
    this.matchLoader?.dispose(); this.matchLoader = null;
    this.mpOverlay?.dispose(); this.mpOverlay = null;
    this.mp?.disconnect(); this.mp = null;
    GLBCarLoader.dispose();
    this.clearCars();
    this.ball?.dispose(); this.ball = null;
    this.particles?.dispose(); this.particles = null;
    this.smoke?.dispose(); this.smoke = null;
    this.skids?.dispose(); this.skids = null;
    this.indicators?.dispose(); this.indicators = null;
    this.ballTrail?.dispose(); this.ballTrail = null;
    this.supersonicTrailL?.dispose(); this.supersonicTrailL = null;
    this.supersonicTrailR?.dispose(); this.supersonicTrailR = null;
    this.arenaVfx?.dispose(); this.arenaVfx = null;
    this.goalEffects?.dispose(); this.goalEffects = null;
    this.stadium?.dispose(); this.stadium = null;
    this.lighting?.dispose(); this.lighting = null;
    this.chaseCamera?.dispose(); this.chaseCamera = null;
    this.camera?.dispose(); this.camera = null;
    this.sceneManager?.dispose(); this.sceneManager = null;
    this.renderer?.dispose(); this.renderer = null;
    this.physics?.dispose(); this.physics = null;
    this.hud?.dispose(); this.hud = null;
  }
}
