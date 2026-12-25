import * as THREE from 'three';
import { buildHexEnclosureSegments } from '../physics/ArenaGeometry.js';

function toBufferGeometry(part) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(part.positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(part.uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(part.indices, 1));
  geo.computeVertexNormals();
  return geo;
}

function buildHexLines(segments, material, name) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(segments, 3));
  const lines = new THREE.LineSegments(geo, material);
  lines.name = name;
  return lines;
}

/**
 * Builds the visible Metro Dome playable shell directly from ArenaGeometry data:
 * - Geometric turf playing surface (flat center)
 * - Dark carbon-weave curved driveable perimeter ramps & rounded corners
 * - Transparent glass upper enclosure & overhead dome
 * - Glowing hexagonal wireframe safety mesh (blue / neutral / orange)
 * - Recessed tunnel goals with rounded-arch metallic frames, interior ribs, lighting & rear nets
 */
export function buildArenaShell(arenaData, materials, box) {
  const group = new THREE.Group();
  group.name = 'arena-shell';
  const { arena } = arenaData;
  const halfW = arena.width * 0.5;
  const halfL = arena.length * 0.5;
  const halfGW = arena.goalWidth * 0.5;
  const goalH = arena.goalHeight;
  const goalD = arena.goalDepth;

  // 1. Flat geometric arcade turf floor
  const floorMesh = new THREE.Mesh(toBufferGeometry(arenaData.floor), materials.pitch);
  floorMesh.name = 'arena-turf-floor';
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // 2. Curved driveable perimeter ramps & rounded corners (continuous single surface)
  const rampMesh = new THREE.Mesh(toBufferGeometry(arenaData.ramp), materials.ramp);
  rampMesh.name = 'arena-curved-ramps';
  rampMesh.receiveShadow = true;
  rampMesh.castShadow = false;
  group.add(rampMesh);

  // 3. Recessed goal floors & metallic tunnel interiors
  const goalFloorMesh = new THREE.Mesh(toBufferGeometry(arenaData.goalFloor), materials.goalFloor);
  goalFloorMesh.name = 'arena-goal-floors';
  goalFloorMesh.receiveShadow = true;
  group.add(goalFloorMesh);

  const goalInteriorMesh = new THREE.Mesh(
    toBufferGeometry(arenaData.goalInterior),
    materials.goalInterior,
  );
  goalInteriorMesh.name = 'arena-goal-interiors';
  goalInteriorMesh.receiveShadow = true;
  group.add(goalInteriorMesh);

  // 4. Transparent upper glass walls & domed ceiling (render after opaque geometry)
  const glassMesh = new THREE.Mesh(toBufferGeometry(arenaData.glass), materials.glass);
  glassMesh.name = 'arena-glass-enclosure';
  glassMesh.renderOrder = 2;
  group.add(glassMesh);

  // 5. Continuous hexagonal safety wireframe cage hugging the curved dome
  const hexData = buildHexEnclosureSegments(arena, 3.3);
  const hexGroup = new THREE.Group();
  hexGroup.name = 'arena-hex-cage';
  hexGroup.add(buildHexLines(hexData.blue, materials.hexBlue, 'hex-cage-blue'));
  hexGroup.add(buildHexLines(hexData.orange, materials.hexOrange, 'hex-cage-orange'));
  hexGroup.add(buildHexLines(hexData.neutral, materials.hexNeutral, 'hex-cage-neutral'));
  group.add(hexGroup);

  // 6. Glowing perimeter base seam ring right at the wall/ramp top edge (y = floorCurveRadius)
  const stations = arenaData.stations;
  for (let i = 0; i < stations.length; i++) {
    const a = stations[i];
    const b = stations[(i + 1) % stations.length];
    const midZ = (a.pz + b.pz) * 0.5;
    const midX = (a.px + b.px) * 0.5;
    // Skip seam bar right across the open goal mouth
    if (a.tag === 'end' && b.tag === 'end' && Math.abs(midX) < halfGW - 0.1) {
      continue;
    }
    const segLen = Math.hypot(b.px - a.px, b.pz - a.pz);
    const angle = Math.atan2(b.px - a.px, b.pz - a.pz);
    const mat =
      midZ > 2.5 ? materials.teamBlue : midZ < -2.5 ? materials.teamOrange : materials.frame;

    const strip = box(
      group,
      [0.24, 0.22, segLen + 0.08],
      [midX - (a.nx + b.nx) * 0.06, arena.floorCurveRadius + 0.12, midZ - (a.nz + b.nz) * 0.06],
      mat,
      false,
      false,
    );
    strip.rotation.y = angle;
  }

  // 7. Recessed tunnel goals: rounded arch steel frame, LED trim, structural ribs, rear netting & internal glow
  const goalLights = [];
  for (const end of [-1, 1]) {
    const goalGroup = new THREE.Group();
    goalGroup.name = end > 0 ? 'goal-frame-blue' : 'goal-frame-orange';
    const frontZ = end * halfL;
    const backZ = end * (halfL + goalD);
    const teamMat = end > 0 ? materials.teamBlue : materials.teamOrange;
    const frameW = halfGW + 0.45;
    const frameH = goalH + 0.45;

    // Rounded-top outer goal surround portal
    const cornerR = 2.0;
    const makeArchCurve = (inset, zPos) => {
      const w = frameW - inset;
      const h = frameH - inset;
      const r = Math.min(cornerR, w * 0.25, h * 0.35);
      const path = new THREE.CurvePath();
      path.add(new THREE.LineCurve3(new THREE.Vector3(-w, 0, zPos), new THREE.Vector3(-w, h - r, zPos)));
      const arcL = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-w, h - r, zPos),
        new THREE.Vector3(-w, h, zPos),
        new THREE.Vector3(-w + r, h, zPos),
      );
      path.add(arcL);
      path.add(new THREE.LineCurve3(new THREE.Vector3(-w + r, h, zPos), new THREE.Vector3(w - r, h, zPos)));
      const arcR = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(w - r, h, zPos),
        new THREE.Vector3(w, h, zPos),
        new THREE.Vector3(w, h - r, zPos),
      );
      path.add(arcR);
      path.add(new THREE.LineCurve3(new THREE.Vector3(w, h - r, zPos), new THREE.Vector3(w, 0, zPos)));
      return path;
    };

    // Main outer structural steel portal
    const outerPortal = new THREE.Mesh(
      new THREE.TubeGeometry(makeArchCurve(-0.15, frontZ + end * 0.28), 44, 0.52, 10, false),
      materials.steel,
    );
    outerPortal.castShadow = true;
    goalGroup.add(outerPortal);

    // Bright metallic trim arch
    const trimPortal = new THREE.Mesh(
      new THREE.TubeGeometry(makeArchCurve(0.28, frontZ + end * 0.08), 44, 0.22, 8, false),
      materials.frame,
    );
    goalGroup.add(trimPortal);

    // Glowing team-color inner LED portal
    const ledPortal = new THREE.Mesh(
      new THREE.TubeGeometry(makeArchCurve(0.45, frontZ + end * 0.22), 44, 0.14, 8, false),
      teamMat,
    );
    goalGroup.add(ledPortal);

    // Twin corner warning beacons on top of each goal portal
    for (const sx of [-1, 1]) {
      box(goalGroup, [0.85, 0.55, 0.85], [sx * (halfGW - 1.2), goalH + 1.0, frontZ + end * 0.25], materials.steel);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.45, 12), teamMat);
      lamp.position.set(sx * (halfGW - 1.2), goalH + 1.48, frontZ + end * 0.25);
      goalGroup.add(lamp);
    }

    // Ribbed interior tunnel arches & side/roof panels for rich structural depth
    for (let k = 1; k <= 4; k++) {
      const zRib = frontZ + ((backZ - frontZ) * k) / 4.2;
      const rib = new THREE.Mesh(
        new THREE.TubeGeometry(makeArchCurve(0.35, zRib), 32, 0.16, 6, false),
        materials.steelLight,
      );
      goalGroup.add(rib);
    }

    // Subtle dark rear shutter wall with horizontal structural louvers & net mesh in front
    box(goalGroup, [arena.goalWidth, goalH, 0.35], [0, goalH * 0.5, backZ + end * 0.18], materials.concreteDark, false, true);
    for (let y = 1.5; y < goalH; y += 1.5) {
      box(goalGroup, [arena.goalWidth - 0.8, 0.22, 0.22], [0, y, backZ - end * 0.08], materials.steel, false, false);
    }

    // Crisp translucent rear net line grid just inside the tunnel back wall
    const netPts = [];
    const netZ = backZ - end * 0.25;
    for (let x = -halfGW; x <= halfGW; x += 0.9) {
      netPts.push(new THREE.Vector3(x, 0.05, netZ), new THREE.Vector3(x, goalH - 0.05, netZ));
    }
    for (let y = 0.5; y <= goalH - 0.4; y += 0.9) {
      netPts.push(new THREE.Vector3(-halfGW, y, netZ), new THREE.Vector3(halfGW, y, netZ));
    }
    goalGroup.add(
      new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(netPts), materials.net),
    );

    // Subtle internal glowing side floor strips leading into the tunnel
    for (const sx of [-1, 1]) {
      box(goalGroup, [0.22, 0.06, goalD - 0.4], [sx * (halfGW - 0.25), 0.04, frontZ + end * goalD * 0.5], teamMat, false, false);
    }

    // Subtle internal goal point light illuminating the curved tunnel walls
    const goalLight = new THREE.PointLight(
      end > 0 ? '#4eb2ff' : '#ff9c42',
      1.6,
      26,
      1.4,
    );
    goalLight.position.set(0, goalH * 0.65, frontZ + end * goalD * 0.52);
    goalGroup.add(goalLight);
    goalLights.push(goalLight);

    group.add(goalGroup);
  }

  return { group, goalLights };
}
