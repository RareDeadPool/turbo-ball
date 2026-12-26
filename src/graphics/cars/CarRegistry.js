import { GLBCarLoader } from './GLBCarLoader.js';
import { autoRigGLBCar } from './CarAutoRigger.js';
import { enhanceGoliathGLB, enhanceRiotControlGLB, enhanceVulcanGLB } from './GLBMaterialUpgrader.js';
import { buildTerminator } from './models/Terminator.js';
import { buildApexX } from './models/ApexX.js';
import { buildInterceptor } from './models/Interceptor.js';
import { buildJuggernaut } from './models/Juggernaut.js';
import { buildHellfire } from './models/Hellfire.js';
import { buildValkyrie } from './models/Valkyrie.js';
import { buildWarhog } from './models/Warhog.js';
import { buildPhantom } from './models/Phantom.js';

/**
 * Master registry of all 8 TurboBall Arsenal vehicles.
 * Each slot targets `/models/cars/<file>.glb` and gracefully falls back to
 * TurboBall's built-in procedural model if the .glb file is absent.
 */
export const ARSENAL_CARS = Object.freeze([
  Object.freeze({
    id: 'terminator',
    name: 'TERMINATOR',
    codename: 'DM-01',
    classLabel: 'Armored Muscle',
    tagline: 'Low-slung muscle fastback built for booming power-flip strikes.',
    glbUrl: '/models/cars/terminator.glb',
    calibration: { rotationY: -Math.PI * 0.5, scaleMultiplier: 1.0, yOffset: 0, wheelOffset: 0 },
    stats: { handling: 84, armor: 92, aero: 78, turbo: 92 },
    builder: buildTerminator,
  }),
  Object.freeze({
    id: 'scorpion',
    name: 'SCORPION',
    codename: 'SC-88',
    classLabel: 'Cyber Muscle',
    tagline: 'Razor-edged armored interceptor tuned for aggressive kickoff pressure.',
    glbUrl: '/models/cars/scorpion.glb',
    calibration: { rotationY: 0, scaleMultiplier: 1.0, yOffset: 0, wheelOffset: 0 },
    stats: { handling: 90, armor: 82, aero: 92, turbo: 95 },
    builder: buildInterceptor,
  }),
  Object.freeze({
    id: 'apex_x',
    name: 'APEX-X',
    codename: 'OC-09',
    classLabel: 'Stunt Buggy',
    tagline: 'Iconic open-wheel aerial chassis with crisp ball-control balance.',
    glbUrl: '/models/cars/apex_x.glb',
    calibration: { rotationY: -Math.PI * 0.5, scaleMultiplier: 1.0, yOffset: 0, wheelOffset: 0 },
    stats: { handling: 98, armor: 72, aero: 90, turbo: 90 },
    builder: buildApexX,
  }),
  Object.freeze({
    id: 'ronin',
    name: 'RONIN',
    codename: 'RB-16',
    classLabel: 'JDM Street Coupe',
    tagline: 'Widebody drift coupe built for razor-tight powerslides and flicks.',
    glbUrl: '/models/cars/ronin.glb',
    calibration: { rotationY: 0, scaleMultiplier: 1.0, yOffset: 0, wheelOffset: 0 },
    stats: { handling: 95, armor: 68, aero: 92, turbo: 89 },
    builder: buildPhantom,
  }),
  Object.freeze({
    id: 'riot_control',
    name: 'RIOT CONTROL',
    codename: 'RC-99',
    classLabel: 'Armored Enforcer',
    tagline: 'Heavy vintage riot van refit with roof siren beacons & twin boosters.',
    glbUrl: '/models/cars/riot_control.glb',
    calibration: { rotationY: 0, scaleMultiplier: 1.0, yOffset: 0, wheelOffset: 0 },
    enhancer: enhanceRiotControlGLB,
    stats: { handling: 76, armor: 98, aero: 64, turbo: 91 },
    builder: buildHellfire,
  }),
  Object.freeze({
    id: 'goliath',
    name: 'GOLIATH',
    codename: 'GV-07',
    classLabel: 'Armored Heavy Van',
    tagline: 'Heavy bull-bar fortress dominating 50/50 challenges and goal-line blocks.',
    glbUrl: '/models/cars/goliath.glb',
    calibration: { rotationY: 0, scaleMultiplier: 1.0, yOffset: 0, wheelOffset: 0 },
    enhancer: enhanceGoliathGLB,
    stats: { handling: 74, armor: 100, aero: 66, turbo: 90 },
    builder: buildJuggernaut,
  }),
  Object.freeze({
    id: 'vulcan',
    name: 'VULCAN',
    codename: 'FP-01',
    classLabel: 'Jet-Wing Racer',
    tagline: 'Refit aerospace hull with carbon armor, turbine rims & twin thrusters.',
    glbUrl: '/models/cars/vulcan.glb',
    calibration: { rotationY: -Math.PI * 0.5, scaleMultiplier: 1.0, yOffset: 0, wheelOffset: 0 },
    enhancer: enhanceVulcanGLB,
    stats: { handling: 96, armor: 68, aero: 100, turbo: 96 },
    builder: buildValkyrie,
  }),
  Object.freeze({
    id: 'aftershock',
    name: 'AFTERSHOCK',
    codename: 'FN-01',
    classLabel: 'Rally Hatchback',
    tagline: 'Boxy wide-stance street hatch built for booming clears & clean flicks.',
    glbUrl: '/models/cars/aftershock.glb',
    calibration: { rotationY: -Math.PI * 0.5, scaleMultiplier: 1.0, yOffset: 0, wheelOffset: 0 },
    stats: { handling: 94, armor: 82, aero: 86, turbo: 95 },
    builder: buildWarhog,
  }),
]);

const LEGACY_ALIASES = Object.freeze({
  'apex-x': 'apex_x',
  interceptor: 'scorpion',
  phantom: 'ronin',
  takumi: 'ronin',
  hellfire: 'riot_control',
  ripper: 'riot_control',
  reaper: 'riot_control',
  juggernaut: 'goliath',
  marauder: 'goliath',
  valkyrie: 'vulcan',
  warhog: 'aftershock',
});

export function normalizeCarId(carId) {
  return LEGACY_ALIASES[carId] ?? carId;
}

export function getCarMeta(carId) {
  const norm = normalizeCarId(carId);
  return ARSENAL_CARS.find((c) => c.id === norm) ?? ARSENAL_CARS[0];
}

/** Synchronous procedural fallback builder (always succeeds immediately). */
export function buildArsenalCar(carId = 'terminator', config = {}) {
  const meta = getCarMeta(carId);
  return meta.builder(config);
}

/**
 * Primary async loader: attempts to load & auto-rig `/models/cars/<file>.glb`
 * (cached + SkeletonUtils-cloned) and gracefully falls back to the procedural
 * car model if the `.glb` is missing or fails to parse.
 */
export async function resolveCarRig(carId = 'terminator', config = {}, extraCalibration = null) {
  const meta = getCarMeta(carId);
  if (meta.glbUrl) {
    const loaded = await GLBCarLoader.loadClonedScene(meta.glbUrl);
    if (loaded?.scene) {
      const rig = autoRigGLBCar(meta.id, loaded.scene, {
        calibration: { ...meta.calibration, ...(extraCalibration ?? {}) },
        config,
        targetLength: 4.55,
      });
      return meta.enhancer ? meta.enhancer(rig, config) : rig;
    }
  }
  return meta.builder({
    ...config,
    primaryColor: config.primaryColor || '#146ee0',
  });
}
