import { buildTerminator } from './models/Terminator.js';
import { buildApexX } from './models/ApexX.js';
import { buildInterceptor } from './models/Interceptor.js';
import { buildJuggernaut } from './models/Juggernaut.js';
import { buildHellfire } from './models/Hellfire.js';
import { buildValkyrie } from './models/Valkyrie.js';
import { buildWarhog } from './models/Warhog.js';
import { buildPhantom } from './models/Phantom.js';

/**
 * Master registry of all 8 original TurboBall Arsenal car models.
 * Cosmetic stat bars keep gameplay hitboxes & handling 100% fair and balanced.
 */
export const ARSENAL_CARS = Object.freeze([
  Object.freeze({
    id: 'terminator',
    name: 'TERMINATOR',
    codename: 'MK-IV',
    classLabel: 'Armored Muscle',
    tagline: 'Riveted fastback bruiser with twin deck-mounted jet turbines.',
    stats: { handling: 82, armor: 92, aero: 74, turbo: 90 },
    builder: buildTerminator,
  }),
  Object.freeze({
    id: 'apex-x',
    name: 'APEX-X',
    codename: 'AX-09',
    classLabel: 'Stunt Buggy',
    tagline: 'Open-wheel coilover agility built for aerial flip strikes.',
    stats: { handling: 96, armor: 64, aero: 86, turbo: 88 },
    builder: buildApexX,
  }),
  Object.freeze({
    id: 'interceptor',
    name: 'INTERCEPTOR',
    codename: 'CW-84',
    classLabel: 'Cyber Wedge',
    tagline: 'Razor-flat hypercar wedge tuned for supersonic dribbles.',
    stats: { handling: 90, armor: 68, aero: 95, turbo: 94 },
    builder: buildInterceptor,
  }),
  Object.freeze({
    id: 'juggernaut',
    name: 'JUGGERNAUT',
    codename: 'APC-7',
    classLabel: 'Tactical Van',
    tagline: 'Heavy bolted bull-bar fortress that dominates midfield blocks.',
    stats: { handling: 70, armor: 100, aero: 62, turbo: 86 },
    builder: buildJuggernaut,
  }),
  Object.freeze({
    id: 'hellfire',
    name: 'HELLFIRE',
    codename: 'V8-66',
    classLabel: 'Hot Rod',
    tagline: 'Chopped-roof dragster with exposed blown V8 & chrome headers.',
    stats: { handling: 78, armor: 76, aero: 70, turbo: 98 },
    builder: buildHellfire,
  }),
  Object.freeze({
    id: 'valkyrie',
    name: 'VALKYRIE',
    codename: 'FP-01',
    classLabel: 'Hyper-Proto',
    tagline: 'Needle-nose open-wheel prototype with fighter canopy & nacelles.',
    stats: { handling: 98, armor: 58, aero: 100, turbo: 95 },
    builder: buildValkyrie,
  }),
  Object.freeze({
    id: 'warhog',
    name: 'WARHOG',
    codename: 'DX-4X',
    classLabel: 'Desert Brawler',
    tagline: 'Lifted off-road rig packed with twin nitro tanks & roll-cage.',
    stats: { handling: 74, armor: 96, aero: 60, turbo: 92 },
    builder: buildWarhog,
  }),
  Object.freeze({
    id: 'phantom',
    name: 'PHANTOM',
    codename: 'GT-R9',
    classLabel: 'Street Coupe',
    tagline: 'Wide-haunch pontoon coupe with split dual-fin aero spoiler.',
    stats: { handling: 92, armor: 78, aero: 94, turbo: 91 },
    builder: buildPhantom,
  }),
]);

export function getCarMeta(carId) {
  return ARSENAL_CARS.find((c) => c.id === carId) ?? ARSENAL_CARS[0];
}

export function buildArsenalCar(carId = 'terminator', config = {}) {
  const meta = getCarMeta(carId);
  return meta.builder(config);
}
