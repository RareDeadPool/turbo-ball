import { PHYSICS_CONFIG } from '../physics/PhysicsConfig.js';

const ARENA_COLORS = Object.freeze({
  skyZenith: '#4e6b85',
  skyHorizon: '#d4b082',
  fog: '#c4a67d',
  turfA: '#235a34',
  turfB: '#2a683c',
  line: '#eef2ea',
  carbonBase: '#1b2028',
  carbonTrim: '#2d3540',
  teamBlue: '#1b8cff',
  teamBlueGlow: '#4eb2ff',
  teamOrange: '#f57a1f',
  teamOrangeGlow: '#ffa247',
  concrete: '#7b8085',
  concreteDark: '#484d54',
  steel: '#3e4650',
  steelLight: '#9ca6b2',
  frame: '#dfe5ec',
  glass: '#c8dceb',
  boostAmber: '#ffb238',
  boostCore: '#ffe08a',
});

/**
 * Centralized application, rendering, scene, camera, lighting, stadium, and UI configuration.
 * All arena geometry dimensions are derived directly from PHYSICS_CONFIG so visuals and Rapier
 * colliders can never drift apart.
 */
export const CONFIG = Object.freeze({
  app: Object.freeze({
    title: 'TurboBall — Metro Dome',
    containerId: 'app',
    version: '0.3.0',
  }),

  renderer: Object.freeze({
    antialias: true,
    powerPreference: 'high-performance',
    maxPixelRatio: 2,
    shadowsEnabled: true,
    toneMappingExposure: 1.08,
    clearColor: ARENA_COLORS.skyHorizon,
  }),

  scene: Object.freeze({
    backgroundColor: ARENA_COLORS.skyHorizon,
    fog: Object.freeze({
      enabled: true,
      color: ARENA_COLORS.fog,
      near: 140,
      far: 460,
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
      minDistance: 6,
      maxDistance: 210,
    }),
    chase: Object.freeze({
      distance: 13.5,
      height: 5.4,
      lookAhead: 4.5,
      damping: 8.5,
      margin: 1.5,
    }),
  }),

  stadium: Object.freeze({
    arena: PHYSICS_CONFIG.arena,
    colors: ARENA_COLORS,
    lighting: Object.freeze({
      hemisphereSky: '#c7e0f7',
      hemisphereGround: '#544a38',
      hemisphereIntensity: 1.05,
      sunColor: '#ffe1b5',
      sunIntensity: 2.35,
      sunPosition: Object.freeze({ x: 65, y: 78, z: -48 }),
      rimColor: '#9cc8f5',
      rimIntensity: 0.75,
      rimPosition: Object.freeze({ x: -70, y: 40, z: 55 }),
      floodIntensity: 0.55,
      shadowMapSize: 2048,
    }),
    quality: Object.freeze({
      maxPixelRatio: 2,
      anisotropy: 8,
    }),
  }),

  match: Object.freeze({
    goalResetDelay: 2.4,
  }),

  input: Object.freeze({
    bindings: Object.freeze({
      accelerate: Object.freeze(['KeyW', 'ArrowUp']),
      brake: Object.freeze(['KeyS', 'ArrowDown']),
      steerLeft: Object.freeze(['KeyA', 'ArrowLeft']),
      steerRight: Object.freeze(['KeyD', 'ArrowRight']),
      boost: Object.freeze(['ShiftLeft', 'ShiftRight']),
      handbrake: Object.freeze(['Space']),
      jump: Object.freeze(['KeyE']),
      resetMatch: Object.freeze(['KeyR']),
      toggleCamera: Object.freeze(['KeyC']),
      toggleBallCam: Object.freeze(['KeyV']),
      triggerGoalEffect: Object.freeze(['KeyG']),
      kickBallTest: Object.freeze(['KeyB']),
    }),
  }),

  hud: Object.freeze({
    updateIntervalSeconds: 0.08,
  }),
});
