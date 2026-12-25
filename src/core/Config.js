import { PHYSICS_CONFIG } from '../physics/PhysicsConfig.js';

const ARENA_COLORS = Object.freeze({
  skyZenith: '#2c4c72',
  skyHorizon: '#d9b07e',
  fog: '#c49f74',
  turfA: '#235a34',
  turfB: '#2b6a3e',
  line: '#eef2ea',
  carbonBase: '#1b2028',
  carbonTrim: '#2d3540',
  teamBlue: '#1b8cff',
  teamBlueGlow: '#4eb2ff',
  teamOrange: '#f57a1f',
  teamOrangeGlow: '#ffa247',
  concrete: '#8a8f95',
  concreteDark: '#484e56',
  steel: '#3d4550',
  steelLight: '#a6b0bc',
  frame: '#dfe5ec',
  glass: '#c8dceb',
  boostAmber: '#ffb238',
  boostCore: '#ffe08a',
});

/**
 * Centralized application, rendering, quality, scene, camera, lighting, stadium, and UI configuration.
 * All arena geometry dimensions are derived directly from PHYSICS_CONFIG so visuals and Rapier
 * colliders can never drift apart.
 */
export const CONFIG = Object.freeze({
  app: Object.freeze({
    title: 'TurboBall — Metro Dome',
    containerId: 'app',
    version: '0.8.0',
  }),

  vehicleAssets: Object.freeze({
    playerModelUrl: '/assets/models/dodge_challenger_gt.glb',
    targetLength: PHYSICS_CONFIG.vehicle.length,
    playerPaint: '#126be0',
    playerAccent: '#4eb2ff',
    opponentPaint: '#dc2e1e', // Torch-red widebody Challenger match to user's reference photos!
    opponentAccent: '#ff9624',
  }),

  renderer: Object.freeze({
    antialias: true,
    powerPreference: 'high-performance',
    defaultQuality: 'high', // 'low' | 'medium' | 'high'
    maxPixelRatio: 2,
    shadowsEnabled: true,
    toneMappingExposure: 1.06,
    clearColor: ARENA_COLORS.skyHorizon,
  }),

  scene: Object.freeze({
    backgroundColor: ARENA_COLORS.skyHorizon,
    fog: Object.freeze({
      enabled: true,
      color: ARENA_COLORS.fog,
      near: 145,
      far: 455,
    }),
  }),

  camera: Object.freeze({
    fov: 62,
    near: 0.4,
    far: 700,
    initialMode: 'chase', // 'chase' | 'overview' | 'orbit'
    overviewPosition: Object.freeze({ x: 56, y: 40, z: 74 }),
    overviewTarget: Object.freeze({ x: 0, y: 4, z: 0 }),
    orbitPosition: Object.freeze({ x: 48, y: 30, z: 62 }),
    orbitTarget: Object.freeze({ x: 0, y: 3, z: 0 }),
    orbit: Object.freeze({
      enabled: true,
      enableDamping: true,
      dampingFactor: 0.08,
      maxPolarAngle: Math.PI / 2.02,
      minDistance: 4.5,
      maxDistance: 210,
    }),
    chase: Object.freeze({
      distance: 12.8,
      height: 5.0,
      lookAhead: 4.5,
      damping: 8.8,
      margin: 1.5,
    }),
  }),

  stadium: Object.freeze({
    arena: PHYSICS_CONFIG.arena,
    colors: ARENA_COLORS,
    lighting: Object.freeze({
      // Low moody hemisphere ambient so normal/roughness maps carve deep shadow contrast
      hemisphereSky: '#6b88a3',
      hemisphereGround: '#1e1b14',
      hemisphereIntensity: 0.34,
      sunColor: '#ffdfb0',
      sunIntensity: 3.15,
      sunPosition: Object.freeze({ x: 65, y: 80, z: -46 }),
      rimColor: '#7eb4f0',
      rimIntensity: 1.35,
      rimPosition: Object.freeze({ x: -72, y: 42, z: 58 }),
      floodIntensity: 1.15,
      shadowMapSize: 2048,
    }),
    quality: Object.freeze({
      maxPixelRatio: 2,
      anisotropy: 8,
    }),
  }),

  match: Object.freeze({
    goalResetDelay: 2.5,
  }),

  input: Object.freeze({
    bindings: Object.freeze({
      accelerate: Object.freeze(['KeyW', 'ArrowUp']),
      brake: Object.freeze(['KeyS', 'ArrowDown']),
      steerLeft: Object.freeze(['KeyA', 'ArrowLeft']),
      steerRight: Object.freeze(['KeyD', 'ArrowRight']),
      boost: Object.freeze(['ShiftLeft', 'ShiftRight']),
      // First Space jumps; distinct second Space within dodgeWindow triggers front flip!
      jump: Object.freeze(['Space']),
      handbrake: Object.freeze(['ControlLeft', 'ControlRight', 'KeyX']),
      airRollLeft: Object.freeze(['KeyQ']),
      airRollRight: Object.freeze(['KeyZ']),
      resetMatch: Object.freeze(['KeyR']),
      toggleCamera: Object.freeze(['KeyC']),
      toggleBallCam: Object.freeze(['KeyV']),
      triggerGoalEffect: Object.freeze(['KeyG']),
      kickBallTest: Object.freeze(['KeyB']),
      cycleQuality: Object.freeze(['KeyP']),
      toggleMute: Object.freeze(['KeyM']),
    }),
  }),

  hud: Object.freeze({
    updateIntervalSeconds: 0.08,
  }),
});
