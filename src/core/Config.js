import { PHYSICS_CONFIG } from '../physics/PhysicsConfig.js';

const ARENA_COLORS = Object.freeze({
  skyZenith: '#102032',
  skyHorizon: '#637e96',
  fog: '#2d4154',
  line: '#d6ebf8',
  carbonBase: '#1b2632',
  carbonTrim: '#2a3846',
  teamBlue: '#1b8cff',
  teamBlueGlow: '#5ec2ff',
  teamOrange: '#f57a1f',
  teamOrangeGlow: '#ffa247',
  concrete: '#7a8a99',
  concreteDark: '#3f4d5c',
  steel: '#3d4956',
  steelLight: '#92a6ba',
  frame: '#b8ccde',
  glass: '#b8d8ee',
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
    playerPaint: '#146ee0',
    playerAccent: '#4ec0ff',
    opponentPaint: '#e85d14', // Team Orange battle-worn metallic paint
    opponentAccent: '#ffa247',
  }),

  renderer: Object.freeze({
    antialias: true,
    powerPreference: 'high-performance',
    defaultQuality: 'high', // 'low' | 'medium' | 'high'
    maxPixelRatio: 2,
    shadowsEnabled: true,
    toneMappingExposure: 1.04,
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
      // High-contrast icy stadium shadows vs crisp overhead white-blue floodlights
      hemisphereSky: '#688cb0',
      hemisphereGround: '#1a2430',
      hemisphereIntensity: 0.3,
      sunColor: '#e4f0ff',
      sunIntensity: 3.1,
      sunPosition: Object.freeze({ x: 65, y: 80, z: -46 }),
      rimColor: '#72b0f2',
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
      scoreboard: Object.freeze(['Tab']),
      freeplayPass: Object.freeze(['KeyF']),
      freeplayGoal: Object.freeze(['KeyG']),
      kickBallTest: Object.freeze(['KeyB']),
      cycleQuality: Object.freeze(['KeyP']),
      toggleMute: Object.freeze(['KeyM']),
      pause: Object.freeze(['Escape']),
      toggleDiag: Object.freeze(['F3']),
      quickPlay: Object.freeze(['Enter']),
    }),
  }),

  hud: Object.freeze({
    updateIntervalSeconds: 0.08,
  }),
});
