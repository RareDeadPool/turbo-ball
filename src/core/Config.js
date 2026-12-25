import { PHYSICS_CONFIG } from '../physics/PhysicsConfig.js';

const STADIUM_COLORS = Object.freeze({
  sky: '#b9cbd6',
  turfA: '#2f7d46',
  turfB: '#388a4f',
  line: '#eef4ea',
  board: '#27313c',
  teamA: '#14a3a8',
  teamB: '#ee6a4d',
  concrete: '#aeb4b8',
  frame: '#e8ebed',
  steel: '#59636e',
  canopy: '#e9e4d8',
  glass: '#bfe4ee',
});

/**
 * Centralized application, rendering, scene, camera, lighting, stadium, and UI configuration.
 * Physics dimensions are pulled from PHYSICS_CONFIG so visuals and Rapier colliders stay aligned.
 */
export const CONFIG = Object.freeze({
  app: Object.freeze({
    title: 'TurboBall',
    containerId: 'app',
    version: '0.2.0',
  }),

  renderer: Object.freeze({
    antialias: true,
    powerPreference: 'high-performance',
    maxPixelRatio: 2,
    shadowsEnabled: true,
    toneMappingExposure: 1.0,
    clearColor: STADIUM_COLORS.sky,
  }),

  scene: Object.freeze({
    backgroundColor: STADIUM_COLORS.sky,
    fog: Object.freeze({
      enabled: true,
      color: STADIUM_COLORS.sky,
      near: 150,
      far: 420,
    }),
  }),

  camera: Object.freeze({
    fov: 60,
    near: 0.5,
    far: 600,
    initialPosition: Object.freeze({ x: 62, y: 52, z: 82 }),
    initialTarget: Object.freeze({ x: 0, y: 0, z: 0 }),
    orbit: Object.freeze({
      enabled: true,
      enableDamping: true,
      dampingFactor: 0.08,
      maxPolarAngle: Math.PI / 2.1,
      minDistance: 8,
      maxDistance: 220,
    }),
    chase: Object.freeze({
      distance: 14,
      height: 7,
      damping: 5,
      margin: 1,
    }),
  }),

  // Matches Claude's VisualConfig contract while keeping field/wall/goal synced to PHYSICS_CONFIG.
  stadium: Object.freeze({
    field: Object.freeze({
      width: PHYSICS_CONFIG.ground.width,
      length: PHYSICS_CONFIG.ground.depth,
    }),
    wall: Object.freeze({
      height: PHYSICS_CONFIG.arena.wallHeight,
      boardHeight: 1.6,
    }),
    goal: Object.freeze({
      width: PHYSICS_CONFIG.arena.goalWidth,
      height: PHYSICS_CONFIG.arena.goalHeight,
      depth: PHYSICS_CONFIG.arena.goalDepth,
      postRadius: 0.3,
    }),
    stands: Object.freeze({
      tiers: 6,
      tierDepth: 2,
      tierRise: 1.1,
      baseHeight: 2.4,
      setback: 3,
    }),
    colors: STADIUM_COLORS,
    lighting: Object.freeze({
      hemisphere: 1.3,
      sun: 1.8,
      flood: 0.5,
      shadowMapSize: 2048,
    }),
    camera: Object.freeze({
      fov: 60,
      distance: 14,
      height: 7,
      damping: 5,
      margin: 1,
    }),
    quality: Object.freeze({
      maxPixelRatio: 2,
      anisotropy: 8,
    }),
  }),

  testObject: Object.freeze({
    color: STADIUM_COLORS.teamA,
    roughness: 0.45,
    metalness: 0.12,
  }),

  input: Object.freeze({
    bindings: Object.freeze({
      accelerate: Object.freeze(['KeyW', 'ArrowUp']),
      brake: Object.freeze(['KeyS', 'ArrowDown']),
      steerLeft: Object.freeze(['KeyA', 'ArrowLeft']),
      steerRight: Object.freeze(['KeyD', 'ArrowRight']),
      boost: Object.freeze(['ShiftLeft', 'ShiftRight']),
      handbrake: Object.freeze(['Space']),
      resetTest: Object.freeze(['KeyR']),
      toggleCamera: Object.freeze(['KeyC']),
      triggerGoalEffect: Object.freeze(['KeyG']),
    }),
  }),

  hud: Object.freeze({
    updateIntervalSeconds: 0.1,
  }),
});
