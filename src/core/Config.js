import { PHYSICS_CONFIG } from '../physics/PhysicsConfig.js';

/**
 * Centralized application, rendering, scene, camera, lighting, and UI configuration.
 * Physics constants remain in PhysicsConfig.js to keep physics decoupled from rendering.
 */
export const CONFIG = Object.freeze({
  app: Object.freeze({
    title: 'TurboBall',
    containerId: 'app',
    version: '0.1.0',
  }),

  renderer: Object.freeze({
    antialias: true,
    powerPreference: 'high-performance',
    maxPixelRatio: 2,
    shadowsEnabled: true,
    toneMappingExposure: 1.0,
    clearColor: 0x0f1621,
  }),

  scene: Object.freeze({
    backgroundColor: 0x101826,
    fog: Object.freeze({
      enabled: true,
      color: 0x101826,
      near: 45,
      far: 150,
    }),
  }),

  camera: Object.freeze({
    fov: 55,
    near: 0.1,
    far: 300,
    initialPosition: Object.freeze({ x: 14, y: 10, z: 18 }),
    initialTarget: Object.freeze({ x: 0, y: 2.2, z: 0 }),
  }),

  lighting: Object.freeze({
    hemisphere: Object.freeze({
      skyColor: 0xdbeafe,
      groundColor: 0x24303c,
      intensity: 0.9,
    }),
    keyLight: Object.freeze({
      color: 0xffffff,
      intensity: 1.6,
      position: Object.freeze({ x: 24, y: 36, z: 20 }),
      shadowMapSize: 2048,
      shadowBounds: 45,
      shadowNear: 1,
      shadowFar: 120,
      shadowBias: -0.0005,
    }),
  }),

  stadium: Object.freeze({
    width: PHYSICS_CONFIG.ground.width,
    depth: PHYSICS_CONFIG.ground.depth,
    surfaceColor: 0x2b3646,
    gridMajorColor: 0x4f647f,
    gridMinorColor: 0x38465a,
    gridDivisions: 40,
  }),

  testObject: Object.freeze({
    color: 0x38bdf8,
    roughness: 0.4,
    metalness: 0.15,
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
    }),
  }),

  hud: Object.freeze({
    updateIntervalSeconds: 0.1,
  }),
});
