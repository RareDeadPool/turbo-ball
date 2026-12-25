import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Builds a single sculpted spectator silhouette (rounded torso + shoulders + head)
 * merged into one BufferGeometry for crisp 1-draw-call InstancedMesh rendering.
 */
function createSpectatorGeometry() {
  const torso = new THREE.CylinderGeometry(0.24, 0.21, 0.62, 8);
  torso.translate(0, 0.31, 0);
  const shoulders = new THREE.SphereGeometry(0.26, 8, 6);
  shoulders.scale(1.18, 0.6, 0.75);
  shoulders.translate(0, 0.56, 0);
  const head = new THREE.SphereGeometry(0.16, 8, 6);
  head.translate(0, 0.82, 0);

  // Normalize attributes before merging
  const clean = (g) => {
    const ng = g.index ? g.toNonIndexed() : g.clone();
    ng.deleteAttribute('uv');
    return ng;
  };
  const merged = mergeGeometries([clean(torso), clean(shoulders), clean(head)], false);
  torso.dispose();
  shoulders.dispose();
  head.dispose();
  merged.computeVertexNormals();
  return merged;
}

/**
 * Builds a contoured stadium seat geometry (seat pan + curved backrest) for InstancedMesh.
 */
function createSeatGeometry() {
  const pan = new THREE.BoxGeometry(0.62, 0.09, 0.52);
  pan.translate(0, 0.22, 0.04);
  const back = new THREE.BoxGeometry(0.62, 0.54, 0.09);
  back.rotateX(0.14);
  back.translate(0, 0.46, 0.26);
  const clean = (g) => {
    const ng = g.index ? g.toNonIndexed() : g.clone();
    ng.deleteAttribute('uv');
    return ng;
  };
  const merged = mergeGeometries([clean(pan), clean(back)], false);
  pan.dispose();
  back.dispose();
  merged.computeVertexNormals();
  return merged;
}

/**
 * Batched Metro Dome stadium architecture:
 * - Instanced sculpted spectators & contoured bucket seats across 3 tiered stands
 * - Concrete retaining walls, dark aisles, walkways, steel handrails
 * - Double-chord lattice roof trusses, diagonal cathedral V-arches & riveted stanchions
 * - Scrolling LED advertising ribbons, feather flags, corner trusses, hanging pennants
 * - Twin live-score jumbotrons, concourse cypress trees & original TurboBall midfield monuments
 */
export function buildArenaStructures(arenaData, materials, box) {
  const group = new THREE.Group();
  group.name = 'arena-structures';
  const { arena, stations } = arenaData;
  const W = arena.width;
  const L = arena.length;
  const H = arena.height;
  const halfW = W * 0.5;
  const halfL = L * 0.5;
  const halfGW = arena.goalWidth * 0.5;
  const goalD = arena.goalDepth;

  const floodlightAnchors = [];
  const animatedFlags = [];

  // Reusable batching collectors for low draw calls
  const steelBoxes = [];
  const steelLightBoxes = [];
  const darkBoxes = [];
  const tmpMat = new THREE.Matrix4();
  const tmpQuat = new THREE.Quaternion();
  const tmpPos = new THREE.Vector3();
  const tmpScale = new THREE.Vector3();
  const upY = new THREE.Vector3(0, 1, 0);

  const pushBox = (list, sx, sy, sz, px, py, pz, rotY = 0) => {
    tmpPos.set(px, py, pz);
    tmpQuat.setFromAxisAngle(upY, rotY);
    tmpScale.set(sx, sy, sz);
    list.push(new THREE.Matrix4().compose(tmpPos, tmpQuat, tmpScale));
  };

  // 1. Concrete concourse apron slab beneath the entire arena
  box(group, [W * 3.8, 0.4, L * 2.8], [0, -0.32, 0], materials.concreteDark, false, true);

  // 2. Continuous LED advertising ribbon boards wrapping cleanly outside the curved ramp rim
  const ribbonHeight = 1.65;
  const ribbonY = arena.floorCurveRadius + ribbonHeight * 0.5 + 0.16;
  for (let i = 0; i < stations.length; i++) {
    const a = stations[i];
    const b = stations[(i + 1) % stations.length];
    const midX = (a.px + b.px) * 0.5;
    const midZ = (a.pz + b.pz) * 0.5;
    if (a.tag === 'end' && b.tag === 'end' && Math.abs(midX) < halfGW + 0.3) continue;

    const len = Math.hypot(b.px - a.px, b.pz - a.pz);
    const angle = Math.atan2(b.px - a.px, b.pz - a.pz);
    const nAvgX = (a.nx + b.nx) * 0.5;
    const nAvgZ = (a.nz + b.nz) * 0.5;
    const nLen = Math.hypot(nAvgX, nAvgZ) || 1;
    const ox = -nAvgX / nLen;
    const oz = -nAvgZ / nLen;

    pushBox(darkBoxes, 0.36, ribbonHeight + 0.34, len + 0.16, midX + ox * 0.25, ribbonY, midZ + oz * 0.25, angle);

    const ledGeo = new THREE.PlaneGeometry(len + 0.04, ribbonHeight);
    const u0 = a.u * 6;
    const u1 = ((i + 1) % stations.length === 0 ? 1 : b.u) * 6;
    const uvs = ledGeo.attributes.uv;
    uvs.setXY(0, u0, 1);
    uvs.setXY(1, u1, 1);
    uvs.setXY(2, u0, 0);
    uvs.setXY(3, u1, 0);
    uvs.needsUpdate = true;
    const led = new THREE.Mesh(ledGeo, materials.ledRibbon);
    led.position.set(midX + ox * 0.05, ribbonY, midZ + oz * 0.05);
    led.lookAt(midX - ox * 5, ribbonY, midZ - oz * 5);
    group.add(led);
  }

  // 3. Perimeter steel stanchions, base plates, team feather flags & directional chevrons
  const flagGeo = new THREE.PlaneGeometry(1.18, 3.8, 1, 4);
  const posAttr = flagGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    if (y > 0.4) posAttr.setX(i, posAttr.getX(i) * (0.95 - (y / 3.8) * 0.35));
  }
  flagGeo.computeVertexNormals();

  for (const sx of [-1, 1]) {
    const xWall = sx * (halfW + 0.38);
    for (let z = -36; z <= 36; z += 12) {
      pushBox(steelBoxes, 0.56, H - arena.ceilingCurveRadius, 0.48, xWall, (H - arena.ceilingCurveRadius) * 0.5, z);
      pushBox(steelLightBoxes, 0.9, 0.5, 0.9, xWall, 0.25, z);
    }

    for (let z = -32; z <= 32; z += 8) {
      if (Math.abs(z) < 4) continue;
      const isBlue = z > 0;
      const fx = sx * (halfW + 1.65);
      pushBox(steelLightBoxes, 0.11, 5.1, 0.11, fx, ribbonY + 2.9, z);
      const flag = new THREE.Mesh(flagGeo, isBlue ? materials.flagBlue : materials.flagOrange);
      flag.position.set(fx, ribbonY + 4.0, z + (isBlue ? 0.58 : -0.58));
      flag.rotation.y = Math.PI * 0.5;
      group.add(flag);
      animatedFlags.push({ mesh: flag, phase: z * 0.3 + sx });

      // Glowing directional chevron indicator panels behind glass wall (pointing toward nearest goal!)
      const chevMat = isBlue ? materials.teamBlue : materials.teamOrange;
      const chevSign = isBlue ? 1 : -1;
      for (const cy of [-0.45, 0.45]) {
        const bar = box(group, [0.16, 1.05, 0.22], [sx * (halfW + 0.55), ribbonY + 2.8 + cy, z + chevSign * 0.2], chevMat, false, false);
        bar.rotation.x = cy > 0 ? chevSign * -0.65 : chevSign * 0.65;
      }
    }
  }

  // Open-frame corner lattice truss towers flanking each goal
  for (const end of [-1, 1]) {
    const teamBannerMat = end > 0 ? materials.flagBlue : materials.flagOrange;
    for (const sx of [-1, 1]) {
      const tx = sx * (halfGW + 6.8);
      const tz = end * (halfL + 3.4);
      for (const lx of [-1.15, 1.15]) {
        for (const lz of [-1.15, 1.15]) {
          pushBox(steelBoxes, 0.3, 17, 0.3, tx + lx, 8.5, tz + lz);
        }
      }
      for (let y = 3; y <= 16; y += 3.2) {
        pushBox(steelLightBoxes, 2.5, 0.22, 0.22, tx, y, tz - 1.15);
        pushBox(steelLightBoxes, 2.5, 0.22, 0.22, tx, y, tz + 1.15);
        pushBox(steelLightBoxes, 0.22, 0.22, 2.5, tx - 1.15, y, tz);
        pushBox(steelLightBoxes, 0.22, 0.22, 2.5, tx + 1.15, y, tz);
      }
      box(group, [1.9, 5.4, 0.14], [tx, 10.2, tz - end * 1.28], teamBannerMat, false, false);
    }
  }

  // 4. Multi-tier spectator stands with sculpted seats & instanced human-silhouette crowd
  const crowdTransforms = [];
  const crowdColors = [];
  const seatTransforms = [];
  const crowdPalette = [
    '#e8edf2', '#1d7ef5', '#f57a1f', '#d93832', '#f2bf38',
    '#3d9b42', '#7e30a8', '#0ea5b8', '#eb6734', '#384aa8',
    '#e8cb3a', '#cf2963', '#8b9eae', '#5d4a3f', '#f0f4f8',
  ];

  const treeTrunkTransforms = [];
  const treeFoliageTransforms = [];

  const buildStandBank = (span, posX, posZ, rotY, tiers, depth, rise, baseH, aisleEvery = 14) => {
    const bank = new THREE.Group();
    bank.position.set(posX, 0, posZ);
    bank.rotation.y = rotY;
    group.add(bank);

    // Concrete retaining facade + upper fascia & handrails
    box(bank, [span, baseH, 0.9], [0, baseH * 0.5, 0], materials.concreteDark, false, true);
    const localQuat = new THREE.Quaternion().setFromAxisAngle(upY, rotY);
    const worldRail = new THREE.Vector3(0, baseH + 0.92, 0.25).applyQuaternion(localQuat).add(bank.position);
    pushBox(steelLightBoxes, span, 0.14, 0.14, worldRail.x, worldRail.y, worldRail.z, rotY);

    const pVec = new THREE.Vector3();
    const sVec = new THREE.Vector3();

    for (let t = 0; t < tiers; t++) {
      const stepY = baseH + t * rise;
      const stepZ = (t + 0.5) * depth;
      box(bank, [span, 0.92, depth + 0.12], [0, stepY - 0.45, stepZ], materials.concrete, false, true);
      box(bank, [span, rise, 0.28], [0, stepY - rise * 0.5, stepZ - depth * 0.5], materials.concreteDark, false, false);

      const seatSpacing = 1.05;
      const seatCount = Math.floor((span - 2.4) / seatSpacing);
      for (let i = 0; i < seatCount; i++) {
        if (i % aisleEvery === 0) continue;
        const lx = (i - (seatCount - 1) * 0.5) * seatSpacing;

        // Every seat gets a contoured bucket seat shell
        pVec.set(lx, stepY, stepZ).applyQuaternion(localQuat).add(bank.position);
        sVec.set(1, 1, 1);
        seatTransforms.push(new THREE.Matrix4().compose(pVec, localQuat, sVec));

        const seed = Math.sin(i * 17.31 + t * 31.7 + posX * 0.11 + posZ * 0.17) * 43758.5453;
        const frac = seed - Math.floor(seed);
        if (frac < 0.16) continue; // Natural empty seat gaps

        const hScale = 0.88 + frac * 0.3;
        const lean = (frac - 0.5) * 0.14;
        const sq = localQuat.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), lean));
        pVec.set(lx + (frac - 0.5) * 0.12, stepY + 0.15, stepZ + (frac - 0.5) * 0.1).applyQuaternion(localQuat).add(bank.position);
        sVec.set(0.92 + frac * 0.16, hScale, 0.9 + frac * 0.14);
        crowdTransforms.push(new THREE.Matrix4().compose(pVec, sq, sVec));

        const colorHex = crowdPalette[Math.floor(frac * crowdPalette.length) % crowdPalette.length];
        crowdColors.push(new THREE.Color(colorHex));
      }
    }

    const totalDepth = tiers * depth;
    const totalH = baseH + tiers * rise + 2.8;
    box(bank, [span + 1.2, totalH, 1.3], [0, totalH * 0.5, totalDepth + 0.65], materials.concreteDark, false, false);

    // Concourse rear rail & elevated fascia deck band
    const rearRail = new THREE.Vector3(0, baseH + tiers * rise + 1.0, totalDepth - 0.15).applyQuaternion(localQuat).add(bank.position);
    pushBox(steelLightBoxes, span, 0.18, 0.18, rearRail.x, rearRail.y, rearRail.z, rotY);

    if (baseH > 12) {
      box(bank, [span, 1.45, 0.42], [0, baseH - 0.72, -0.45], materials.board, false, false);
    }

    // Upper concourse cypress planter trees (batched!)
    if (baseH > 10) {
      for (let tx = -span * 0.42; tx <= span * 0.42; tx += 12) {
        const treeY = baseH + tiers * rise;
        pVec.set(tx, treeY + 0.75, totalDepth - 0.95).applyQuaternion(localQuat).add(bank.position);
        treeTrunkTransforms.push(new THREE.Matrix4().compose(pVec, localQuat, new THREE.Vector3(1, 1, 1)));
        pVec.set(tx, treeY + 3.25, totalDepth - 0.95).applyQuaternion(localQuat).add(bank.position);
        treeFoliageTransforms.push(new THREE.Matrix4().compose(pVec, localQuat, new THREE.Vector3(1, 1, 1)));
      }
    }
  };

  // Lower, mid, and upper 3-tier bowl seating
  buildStandBank(82, halfW + 4.8, 0, Math.PI * 0.5, 6, 2.0, 0.95, 5.8);
  buildStandBank(82, -(halfW + 4.8), 0, -Math.PI * 0.5, 6, 2.0, 0.95, 5.8);
  buildStandBank(52, 0, halfL + goalD + 4.2, 0, 6, 2.0, 0.95, 5.8);
  buildStandBank(52, 0, -(halfL + goalD + 4.2), Math.PI, 6, 2.0, 0.95, 5.8);

  buildStandBank(74, halfW + 10.5, 0, Math.PI * 0.5, 5, 1.9, 1.0, 14.5);
  buildStandBank(74, -(halfW + 10.5), 0, -Math.PI * 0.5, 5, 1.9, 1.0, 14.5);
  buildStandBank(46, 0, halfL + goalD + 9.5, 0, 5, 1.9, 1.0, 14.5);
  buildStandBank(46, 0, -(halfL + goalD + 9.5), Math.PI, 5, 1.9, 1.0, 14.5);

  for (const end of [-1, 1]) {
    buildStandBank(34, 0, end * (halfL + goalD + 14.5), end > 0 ? 0 : Math.PI, 4, 1.8, 1.05, 22.8);
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      buildStandBank(28, sx * (halfW + 16.5), sz * 26, sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 4, 1.8, 1.05, 22.8);
    }
  }

  // Instantiate contoured bucket seats & sculpted human-silhouette crowd (just 2 draw calls!)
  if (seatTransforms.length > 0) {
    const seatInst = new THREE.InstancedMesh(createSeatGeometry(), materials.seatShell, seatTransforms.length);
    seatInst.name = 'stadium-seats-instanced';
    for (let i = 0; i < seatTransforms.length; i++) seatInst.setMatrixAt(i, seatTransforms[i]);
    seatInst.instanceMatrix.needsUpdate = true;
    group.add(seatInst);
  }

  if (crowdTransforms.length > 0) {
    const crowdInst = new THREE.InstancedMesh(createSpectatorGeometry(), materials.seat, crowdTransforms.length);
    crowdInst.name = 'stadium-crowd-instanced';
    for (let i = 0; i < crowdTransforms.length; i++) {
      crowdInst.setMatrixAt(i, crowdTransforms[i]);
      crowdInst.setColorAt(i, crowdColors[i]);
    }
    crowdInst.instanceMatrix.needsUpdate = true;
    crowdInst.instanceColor.needsUpdate = true;
    group.add(crowdInst);
  }

  if (treeTrunkTransforms.length > 0) {
    const trunks = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.18, 0.25, 1.5, 7),
      materials.trunk,
      treeTrunkTransforms.length,
    );
    const leaves = new THREE.InstancedMesh(
      new THREE.ConeGeometry(1.18, 4.5, 8),
      materials.foliage,
      treeFoliageTransforms.length,
    );
    for (let i = 0; i < treeTrunkTransforms.length; i++) {
      trunks.setMatrixAt(i, treeTrunkTransforms[i]);
      leaves.setMatrixAt(i, treeFoliageTransforms[i]);
    }
    trunks.instanceMatrix.needsUpdate = true;
    leaves.instanceMatrix.needsUpdate = true;
    group.add(trunks, leaves);
  }

  // 5. Twin overhead digital jumbotrons
  for (const end of [-1, 1]) {
    const boardGroup = new THREE.Group();
    boardGroup.position.set(0, 32.5, end * (halfL + goalD + 12));
    boardGroup.lookAt(0, 12, 0);
    box(boardGroup, [22.6, 11.6, 1.35], [0, 0, -0.75], materials.board, false, false);
    box(boardGroup, [23.4, 12.4, 0.55], [0, 0, -1.28], materials.steel, false, false);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(21.0, 10.2), materials.jumbotron);
    screen.position.z = 0.02;
    boardGroup.add(screen);
    for (const sx of [-7.5, 7.5]) {
      box(boardGroup, [0.95, 10.4, 0.95], [sx, -9.6, -1.15], materials.steel, false, false);
    }
    group.add(boardGroup);
  }

  // 6. Double-chord tubular steel roof arches with cross-webbing truss struts
  for (const z of [-40, -18, 18, 40]) {
    const outerCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-halfW - 22, 4, z),
      new THREE.Vector3(0, 56, z),
      new THREE.Vector3(halfW + 22, 4, z),
    );
    const innerCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-halfW - 19, 4, z),
      new THREE.Vector3(0, 52.2, z),
      new THREE.Vector3(halfW + 19, 4, z),
    );
    group.add(new THREE.Mesh(new THREE.TubeGeometry(outerCurve, 56, 0.72, 10, false), materials.steelLight));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(innerCurve, 56, 0.38, 8, false), materials.steel));

    // Truss diagonal web struts connecting outer & inner arch chords
    const webPts = [];
    const segs = 20;
    for (let k = 0; k < segs; k++) {
      const p0 = outerCurve.getPoint(k / segs);
      const q0 = innerCurve.getPoint(k / segs);
      const p1 = outerCurve.getPoint((k + 1) / segs);
      const q1 = innerCurve.getPoint((k + 1) / segs);
      webPts.push(p0, q0, p0, q1);
      if (k === segs - 1) webPts.push(p1, q1);
    }
    group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(webPts), materials.cable));
  }

  // Sweeping side cathedral V-ribs framing the sunlit city skyline
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const sweep = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(sx * (halfW + 26), 0, sz * 4),
        new THREE.Vector3(sx * (halfW + 20), 28, sz * 26),
        new THREE.Vector3(sx * (halfW + 8), 58, sz * 64),
      );
      group.add(new THREE.Mesh(new THREE.TubeGeometry(sweep, 36, 1.38, 12, false), materials.frame));
    }
  }

  // 7. Original midfield sculptural TurboBall monuments
  const spinningRings = [];
  for (const sx of [-1, 1]) {
    const mon = new THREE.Group();
    mon.name = `midfield-monument-${sx > 0 ? 'pos' : 'neg'}`;
    mon.position.set(sx * (halfW + 24), 0, 0);
    box(mon, [8.2, 11.5, 11], [0, 5.75, 0], materials.concreteDark, false, false);
    box(mon, [6.6, 5.2, 8.6], [0, 14.1, 0], materials.steel, false, false);
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.56, 14, 36), materials.frame);
    outerRing.position.set(0, 22.8, 0);
    outerRing.rotation.y = Math.PI * 0.5;
    mon.add(outerRing);
    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.2, 0.22, 10, 28),
      sx > 0 ? materials.teamBlue : materials.teamOrange,
    );
    innerRing.name = `monument-ring-${sx > 0 ? 'pos' : 'neg'}`;
    innerRing.position.set(0, 22.8, 0);
    mon.add(innerRing);
    const orb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(2.1, 2),
      sx > 0 ? materials.teamBlueSolid : materials.teamOrangeSolid,
    );
    orb.position.set(0, 22.8, 0);
    mon.add(orb);
    spinningRings.push(innerRing);
    group.add(mon);
  }

  // 8. Corner floodlight towers & overhead light bar gantries
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const p = new THREE.Vector3(sx * (halfW + 10), 30, sz * (halfL + goalD + 4));
      pushBox(steelBoxes, 1.15, p.y, 1.15, p.x, p.y * 0.5, p.z);
      const head = new THREE.Group();
      head.position.copy(p);
      head.lookAt(0, 2, 0);
      box(head, [7.2, 3.0, 0.7], [0, 0, 0], materials.board, false, false);
      for (let r = -0.68; r <= 0.68; r += 1.36) {
        for (let c = -2.4; c <= 2.4; c += 1.2) {
          box(head, [0.96, 0.96, 0.16], [c, r, 0.38], materials.lamp, false, false);
        }
      }
      group.add(head);
      floodlightAnchors.push(p);
    }
  }

  for (const sx of [-1, 1]) {
    const lx = sx * (halfW - 1.5);
    pushBox(steelBoxes, 0.65, 0.65, 62, lx, H + 4.8, 0);
    for (let z = -26; z <= 26; z += 13) {
      pushBox(steelLightBoxes, 0.48, 5.2, 0.48, lx, H + 2.2, z);
      box(group, [1.15, 0.6, 6.2], [lx - sx * 0.42, H + 4.4, z], materials.lamp, false, false);
    }
  }

  // Flush batched structural box InstancedMeshes
  const flushBoxes = (list, material, name) => {
    if (list.length === 0) return;
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, list.length);
    inst.name = name;
    for (let i = 0; i < list.length; i++) {
      tmpMat.copy(list[i]);
      inst.setMatrixAt(i, tmpMat);
    }
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
  };
  flushBoxes(steelBoxes, materials.steel, 'stadium-steel-instanced');
  flushBoxes(steelLightBoxes, materials.steelLight, 'stadium-trim-instanced');
  flushBoxes(darkBoxes, materials.board, 'stadium-backing-instanced');

  // 9. Overhead cable spans with colorful original geometric pennants
  const pennantColors = [
    '#1b8cff', '#f57a1f', '#eef2ea', '#ffb238', '#38bdf8', '#22c55e', '#e11d48', '#a855f7',
  ];
  const pennantGeo = new THREE.PlaneGeometry(1.4, 2.1);
  for (const z of [-24, 24]) {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-halfW, H + 1.4, z),
      new THREE.Vector3(0, H - 0.8, z),
      new THREE.Vector3(halfW, H + 1.4, z),
    );
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(28)), materials.cable));

    const numFlags = 14;
    for (let f = 1; f < numFlags; f++) {
      const pt = curve.getPoint(f / numFlags);
      const flagMat = new THREE.MeshStandardMaterial({
        color: pennantColors[(f + (z > 0 ? 3 : 0)) % pennantColors.length],
        roughness: 0.72,
        side: THREE.DoubleSide,
      });
      const pennant = new THREE.Mesh(pennantGeo, flagMat);
      pennant.position.set(pt.x, pt.y - 1.05, pt.z);
      group.add(pennant);
      animatedFlags.push({ mesh: pennant, phase: f * 0.65 + z });
    }
  }

  let elapsed = 0;
  const update = (dt) => {
    elapsed += dt;
    for (let i = 0; i < animatedFlags.length; i++) {
      animatedFlags[i].mesh.rotation.x = Math.sin(elapsed * 2.4 + animatedFlags[i].phase) * 0.09;
    }
    for (let i = 0; i < spinningRings.length; i++) {
      spinningRings[i].rotation.y = elapsed * (i === 0 ? 0.5 : -0.5);
      spinningRings[i].rotation.x = elapsed * 0.35;
    }
  };

  return { group, floodlightAnchors, update };
}
