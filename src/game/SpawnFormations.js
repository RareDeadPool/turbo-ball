/**
 * Authentic Rocket League kickoff spawn formations mirrored identically across
 * Team Blue (+Z defending, facing -Z) and Team Orange (-Z defending, facing +Z).
 * Cycles smoothly across kickoffs and rotates 2v2 striker/goalie slots so the player
 * isn't stuck in goal every round.
 */
const BLUE_SLOTS = Object.freeze({
  centerBack: Object.freeze({ x: 0, y: 0.85, z: 36, yaw: Math.PI }),
  farBackLeft: Object.freeze({ x: -7, y: 0.85, z: 34, yaw: Math.PI }),
  farBackRight: Object.freeze({ x: 7, y: 0.85, z: 34, yaw: Math.PI }),
  diagLeft: Object.freeze({ x: -16, y: 0.85, z: 22, yaw: Math.PI - 0.62 }),
  diagRight: Object.freeze({ x: 16, y: 0.85, z: 22, yaw: Math.PI + 0.62 }),
});

function mirrorForTeam(slot, team) {
  if (team === 'blue') {
    return {
      position: { x: slot.x, y: slot.y, z: slot.z },
      yaw: slot.yaw,
    };
  }
  // Exact 180° rotational mirror across center (0, 0) so diagonal kicks match fairly!
  return {
    position: { x: -slot.x, y: slot.y, z: -slot.z },
    yaw: slot.yaw - Math.PI,
  };
}

export const BOT_NAMES = Object.freeze(['VIPER', 'FROST', 'TITAN', 'GHOST', 'APEX']);

export function getKickoffFormation(mode, kickoffIndex, roster) {
  const spawns = new Map();
  const blueCars = roster.filter((c) => c.team === 'blue');
  const orangeCars = roster.filter((c) => c.team === 'orange');

  if (mode === 'freeplay') {
    for (const car of roster) {
      spawns.set(car.id, mirrorForTeam(BLUE_SLOTS.centerBack, car.team));
    }
    return spawns;
  }

  if (mode === '1v1') {
    const cycle = [BLUE_SLOTS.centerBack, BLUE_SLOTS.diagLeft, BLUE_SLOTS.diagRight];
    const picked = cycle[kickoffIndex % cycle.length];
    if (blueCars[0]) spawns.set(blueCars[0].id, mirrorForTeam(picked, 'blue'));
    if (orangeCars[0]) spawns.set(orangeCars[0].id, mirrorForTeam(picked, 'orange'));
    return spawns;
  }

  // 2v2 staggered Rocket League formations (one diagonal striker + one back goalie per team)
  const combos = [
    { striker: BLUE_SLOTS.diagLeft, goalie: BLUE_SLOTS.farBackRight },
    { striker: BLUE_SLOTS.diagRight, goalie: BLUE_SLOTS.farBackLeft },
    { striker: BLUE_SLOTS.diagLeft, goalie: BLUE_SLOTS.centerBack },
    { striker: BLUE_SLOTS.diagRight, goalie: BLUE_SLOTS.centerBack },
  ];
  const combo = combos[kickoffIndex % combos.length];
  const swapRoles = kickoffIndex % 2 === 1;

  const assignTeam = (teamCars, team) => {
    if (teamCars.length === 0) return;
    if (teamCars.length === 1) {
      spawns.set(teamCars[0].id, mirrorForTeam(combo.striker, team));
      return;
    }
    const first = swapRoles ? combo.goalie : combo.striker;
    const second = swapRoles ? combo.striker : combo.goalie;
    spawns.set(teamCars[0].id, mirrorForTeam(first, team));
    spawns.set(teamCars[1].id, mirrorForTeam(second, team));
  };

  assignTeam(blueCars, 'blue');
  assignTeam(orangeCars, 'orange');
  return spawns;
}

export function getShowcaseSpawn() {
  return {
    position: { x: 0, y: 0.85, z: 0 },
    yaw: Math.PI * 0.22,
  };
}
