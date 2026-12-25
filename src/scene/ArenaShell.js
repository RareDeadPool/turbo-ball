import * as THREE from 'three';
import { buildHexEnclosureSegments } from '../physics/ArenaGeometry.js';
import { createPerfMeshTexture } from './PBRTextures.js';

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
 * Builds the playable Metro Dome shell directly from ArenaGeometry data:
 * - Paired PBR turf floor & beveled carbon-hex driveable curved ramps/corners
 * - Reflective physical glass upper enclosure & dome ceiling
 * - Exact honeycomb glowing hexagonal safety mesh
 * - Layered architectural recessed tunnel goals with reinforced anchor brackets,
 *   curved/ribbed interior frames, louvers, fine netting & interior lights
 */
export function buildArenaShell(arenaData, materials, box) {
  const group = new THREE.Group();
  group.name = 'arena-shell';
  const { arena } = arenaData;
  const halfL = arena.length * 0.5;
  const halfGW = arena.goalWidth * 0.5;
  const goalH = arena.goalHeight;
  const goalD = arena.goalDepth;

  // 1. Cracked glacial ice arena floor with paired 2K albedo/roughness/normal maps
  const floorMesh = new THREE.Mesh(toBufferGeometry(arenaData.floor), materials.pitch);
  floorMesh.name = 'arena-ice-floor';
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // 2. Curved driveable perimeter ramps & corners (embossed carbon hex normal/roughness)
  const rampMesh = new THREE.Mesh(toBufferGeometry(arenaData.ramp), materials.ramp);
  rampMesh.name = 'arena-curved-ramps';
  rampMesh.receiveShadow = true;
  rampMesh.castShadow = false;
  group.add(rampMesh);

  // 3. Recessed goal floors & metallic tunnel cladding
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

  // 4. Reflective transparent glass enclosure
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

  // 6. Machined perimeter coping rail + glowing accent seam right at ramp-to-glass border
  const stations = arenaData.stations;
  for (let i = 0; i < stations.length; i++) {
    const a = stations[i];
    const b = stations[(i + 1) % stations.length];
    const midZ = (a.pz + b.pz) * 0.5;
    const midX = (a.px + b.px) * 0.5;
    if (a.tag === 'end' && b.tag === 'end' && Math.abs(midX) < halfGW - 0.1) {
      continue;
    }
    const segLen = Math.hypot(b.px - a.px, b.pz - a.pz);
    const angle = Math.atan2(b.px - a.px, b.pz - a.pz);
    const mat =
      midZ > 2.5 ? materials.teamBlue : midZ < -2.5 ? materials.teamOrange : materials.frame;

    const coping = box(
      group,
      [0.42, 0.34, segLen + 0.12],
      [midX - (a.nx + b.nx) * 0.08, arena.floorCurveRadius + 0.08, midZ - (a.nz + b.nz) * 0.08],
      materials.steel,
      false,
      true,
    );
    coping.rotation.y = angle;

    const strip = box(
      group,
      [0.16, 0.14, segLen + 0.08],
      [midX + (a.nx + b.nx) * 0.04, arena.floorCurveRadius + 0.22, midZ + (a.nz + b.nz) * 0.04],
      mat,
      false,
      false,
    );
    strip.rotation.y = angle;
  }

  // Shared sloped hex-clad armor buttress geometry & material for both goals
  const buttressTex = createPerfMeshTexture(8);
  const buttressMat = new THREE.MeshStandardMaterial({
    color: '#46505c',
    roughness: 0.4,
    metalness: 0.72,
    map: buttressTex.map,
    normalMap: buttressTex.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
  });
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.lineTo(5.8, 0);
  wingShape.lineTo(3.4, goalH + 0.6);
  wingShape.lineTo(0, goalH + 0.6);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.85,
    bevelEnabled: true,
    bevelThickness: 0.16,
    bevelSize: 0.12,
    bevelSegments: 3,
  });
  wingGeo.translate(0, 0, -0.425);

  // 7. Architectural recessed tunnel goals
  const goalLights = [];
  for (const end of [-1, 1]) {
    const goalGroup = new THREE.Group();
    goalGroup.name = end > 0 ? 'goal-frame-blue' : 'goal-frame-orange';
    const frontZ = end * halfL;
    const backZ = end * (halfL + goalD);
    const teamMat = end > 0 ? materials.teamBlue : materials.teamOrange;
    const teamSolid = end > 0 ? materials.teamBlueSolid : materials.teamOrangeSolid;
    const frameW = halfGW + 0.5;
    const frameH = goalH + 0.5;

    const cornerR = 2.1;
    const makeArchCurve = (inset, zPos) => {
      const w = frameW - inset;
      const h = frameH - inset;
      const r = Math.min(cornerR, w * 0.25, h * 0.35);
      const path = new THREE.CurvePath();
      path.add(new THREE.LineCurve3(new THREE.Vector3(-w, 0, zPos), new THREE.Vector3(-w, h - r, zPos)));
      path.add(
        new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(-w, h - r, zPos),
          new THREE.Vector3(-w, h, zPos),
          new THREE.Vector3(-w + r, h, zPos),
        ),
      );
      path.add(new THREE.LineCurve3(new THREE.Vector3(-w + r, h, zPos), new THREE.Vector3(w - r, h, zPos)));
      path.add(
        new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(w - r, h, zPos),
          new THREE.Vector3(w, h, zPos),
          new THREE.Vector3(w, h - r, zPos),
        ),
      );
      path.add(new THREE.LineCurve3(new THREE.Vector3(w, h - r, zPos), new THREE.Vector3(w, 0, zPos)));
      return path;
    };

    // Multi-layer outer collar, brushed metallic bezel, team trim shroud & recessed inner LED tube
    const outerPortal = new THREE.Mesh(
      new THREE.TubeGeometry(makeArchCurve(-0.28, frontZ + end * 0.32), 56, 0.58, 14, false),
      materials.steel,
    );
    outerPortal.castShadow = true;
    outerPortal.receiveShadow = true;
    goalGroup.add(outerPortal);

    const shroudPortal = new THREE.Mesh(
      new THREE.TubeGeometry(makeArchCurve(0.06, frontZ + end * 0.14), 56, 0.34, 12, false),
      teamSolid,
    );
    shroudPortal.castShadow = true;
    goalGroup.add(shroudPortal);

    const trimPortal = new THREE.Mesh(
      new THREE.TubeGeometry(makeArchCurve(0.32, frontZ + end * 0.05), 56, 0.2, 10, false),
      materials.frame,
    );
    goalGroup.add(trimPortal);

    const ledPortal = new THREE.Mesh(
      new THREE.TubeGeometry(makeArchCurve(0.46, frontZ + end * 0.2), 56, 0.12, 8, false),
      teamMat,
    );
    goalGroup.add(ledPortal);

    // Base anchor gusset plinths & sloped hex-clad armor buttresses flanking each goal
    for (const sx of [-1, 1]) {
      const buttress = new THREE.Mesh(wingGeo, buttressMat);
      buttress.position.set(sx * (halfGW + 0.55), 0, frontZ + end * 0.45);
      if (sx < 0) buttress.scale.x = -1;
      buttress.castShadow = true;
      buttress.receiveShadow = true;
      goalGroup.add(buttress);

      // Glowing segmented shoulder LED bar running along sloped buttress edge
      const shoulderBar = box(
        goalGroup,
        [0.24, goalH + 1.0, 0.24],
        [sx * (halfGW + 4.9), (goalH + 0.5) * 0.5, frontZ + end * 0.02],
        teamMat,
        false,
        false,
      );
      shoulderBar.rotation.z = sx * 0.26;

      box(goalGroup, [1.35, 0.22, 1.45], [sx * (halfGW + 0.65), 0.11, frontZ + end * 0.45], materials.board, false, true);

      // Top corner goal beacon pods
      box(goalGroup, [1.0, 0.58, 1.0], [sx * (halfGW - 1.2), goalH + 1.08, frontZ + end * 0.28], materials.steel);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.22, 16), materials.frame);
      collar.position.set(sx * (halfGW - 1.2), goalH + 1.42, frontZ + end * 0.28);
      goalGroup.add(collar);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), teamMat);
      lamp.position.set(sx * (halfGW - 1.2), goalH + 1.56, frontZ + end * 0.28);
      goalGroup.add(lamp);
    }

    // Glowing overhead header LED chevron bar spanning above the goal frame
    box(goalGroup, [arena.goalWidth + 5.2, 0.32, 0.28], [0, goalH + 1.75, frontZ + end * 0.2], teamMat, false, false);
    box(goalGroup, [arena.goalWidth + 7.2, 0.62, 0.52], [0, goalH + 1.95, frontZ + end * 0.45], materials.steel, true, false);

    // Internal tunnel structural ribs & ceiling light strip housings
    for (let k = 1; k <= 4; k++) {
      const zRib = frontZ + ((backZ - frontZ) * k) / 4.2;
      const rib = new THREE.Mesh(
        new THREE.TubeGeometry(makeArchCurve(0.34, zRib), 36, 0.18, 8, false),
        materials.steelLight,
      );
      goalGroup.add(rib);
    }
    for (const sx of [-4.5, 4.5]) {
      box(goalGroup, [0.55, 0.14, goalD - 1.2], [sx, goalH - 0.12, frontZ + end * goalD * 0.5], materials.lamp, false, false);
    }

    // Reinforced dark rear shutter wall with metallic horizontal acoustic louvers & front netting
    box(goalGroup, [arena.goalWidth, goalH, 0.45], [0, goalH * 0.5, backZ + end * 0.22], materials.concreteDark, false, true);
    for (let y = 1.25; y < goalH; y += 1.25) {
      box(goalGroup, [arena.goalWidth - 0.6, 0.26, 0.28], [0, y, backZ - end * 0.08], materials.steel, false, false);
    }
    const netPts = [];
    const netZ = backZ - end * 0.25;
    for (let x = -halfGW; x <= halfGW; x += 0.75) {
      netPts.push(new THREE.Vector3(x, 0.05, netZ), new THREE.Vector3(x, goalH - 0.05, netZ));
    }
    for (let y = 0.45; y <= goalH - 0.35; y += 0.75) {
      netPts.push(new THREE.Vector3(-halfGW, y, netZ), new THREE.Vector3(halfGW, y, netZ));
    }
    goalGroup.add(
      new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(netPts), materials.net),
    );

    // Subtle internal glowing side floor tracks
    for (const sx of [-1, 1]) {
      box(goalGroup, [0.22, 0.05, goalD - 0.3], [sx * (halfGW - 0.24), 0.03, frontZ + end * goalD * 0.5], teamMat, false, false);
    }

    const goalLight = new THREE.PointLight(end > 0 ? '#4eb2ff' : '#ff9c42', 2.4, 28, 1.4);
    goalLight.position.set(0, goalH * 0.68, frontZ + end * goalD * 0.5);
    goalGroup.add(goalLight);
    goalLights.push(goalLight);

    group.add(goalGroup);
  }

  return { group, goalLights };
}
