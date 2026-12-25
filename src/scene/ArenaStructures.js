import * as THREE from 'three';

/**
 * Surrounding Metro Dome architectural environment:
 * - Multi-tier curved-corner spectator stands with concrete retaining structures & walkways
 * - Dense instanced multicoloured crowds with subtle rhythmic motion
 * - Sweeping diagonal steel roof arches & overhead floodlight bar arrays
 * - Continuous LED advertising ribbon boards around the arena perimeter
 * - Team feather flags, directional chevrons, hanging pennant cables, twin live-score jumbotrons
 * - Upper concourse trees and an original midfield trophy/arch monument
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
  let crowdMesh = null;
  const crowdBaseMatrices = [];
  const crowdCountPerTier = [];

  // 1. Concrete concourse apron slab outside the pitch & goal recesses (y below 0 to avoid z-fighting)
  box(group, [W * 3.8, 0.4, L * 2.8], [0, -0.32, 0], materials.concreteDark, false, true);

  // 2. Continuous LED advertising ribbon board wrapping outside the curved ramp rim
  const ribbonHeight = 1.65;
  const ribbonY = arena.floorCurveRadius + ribbonHeight * 0.5 + 0.12;
  for (let i = 0; i < stations.length; i++) {
    const a = stations[i];
    const b = stations[(i + 1) % stations.length];
    const midX = (a.px + b.px) * 0.5;
    const midZ = (a.pz + b.pz) * 0.5;
    if (a.tag === 'end' && b.tag === 'end' && Math.abs(midX) < halfGW + 0.3) {
      continue;
    }
    const len = Math.hypot(b.px - a.px, b.pz - a.pz);
    const angle = Math.atan2(b.px - a.px, b.pz - a.pz);
    const outX = -(a.nz + b.nz) * 0; // unused helper note
    void outX;
    const nAvgX = (a.nx + b.nx) * 0.5;
    const nAvgZ = (a.nz + b.nz) * 0.5;
    const nLen = Math.hypot(nAvgX, nAvgZ) || 1;
    const ox = -nAvgX / nLen;
    const oz = -nAvgZ / nLen;

    // Backing housing panel slightly outside the glass wall line
    const backing = box(
      group,
      [0.32, ribbonHeight + 0.28, len + 0.15],
      [midX + ox * 0.24, ribbonY, midZ + oz * 0.24],
      materials.board,
      false,
      false,
    );
    backing.rotation.y = angle;

    // Glowing LED face oriented inward toward the pitch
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

  // 3. Perimeter steel stanchions & vertical team feather flags + direction chevrons
  const flagGeo = new THREE.PlaneGeometry(1.15, 3.6, 1, 3);
  const posAttr = flagGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    if (y > 0.5) posAttr.setX(i, posAttr.getX(i) * 0.72);
  }
  flagGeo.computeVertexNormals();

  for (const sx of [-1, 1]) {
    const xWall = sx * (halfW + 0.35);
    for (let z = -36; z <= 36; z += 12) {
      // Main perimeter vertical steel rib
      box(group, [0.48, H - arena.ceilingCurveRadius, 0.42], [xWall, (H - arena.ceilingCurveRadius) * 0.5, z], materials.steel);
    }

    // Team-colored feather flags lining both sidelines behind the LED boards
    for (let z = -32; z <= 32; z += 8) {
      if (Math.abs(z) < 4) continue;
      const isBlue = z > 0;
      const fx = sx * (halfW + 1.6);
      box(group, [0.12, 4.8, 0.12], [fx, ribbonY + 2.8, z], materials.steelLight, false, false);
      const flag = new THREE.Mesh(flagGeo, isBlue ? materials.flagBlue : materials.flagOrange);
      flag.position.set(fx, ribbonY + 3.8, z + (isBlue ? 0.58 : -0.58));
      flag.rotation.y = Math.PI * 0.5;
      group.add(flag);
      animatedFlags.push({ mesh: flag, baseZ: flag.position.z, phase: z * 0.3 + sx });
    }
  }

  // Corner vertical truss towers flanking each goal behind the glass
  for (const end of [-1, 1]) {
    const teamBannerMat = end > 0 ? materials.flagBlue : materials.flagOrange;
    for (const sx of [-1, 1]) {
      const tx = sx * (halfGW + 6.5);
      const tz = end * (halfL + 3.2);
      // Open-frame lattice tower
      for (const lx of [-1.1, 1.1]) {
        for (const lz of [-1.1, 1.1]) {
          box(group, [0.28, 16, 0.28], [tx + lx, 8, tz + lz], materials.steel, false, false);
        }
      }
      for (let y = 3; y <= 15; y += 3) {
        box(group, [2.4, 0.22, 0.22], [tx, y, tz - 1.1], materials.steelLight, false, false);
        box(group, [2.4, 0.22, 0.22], [tx, y, tz + 1.1], materials.steelLight, false, false);
        box(group, [0.22, 0.22, 2.4], [tx - 1.1, y, tz], materials.steelLight, false, false);
        box(group, [0.22, 0.22, 2.4], [tx + 1.1, y, tz], materials.steelLight, false, false);
      }
      // Vertical team banner hanging inside the truss
      box(group, [1.8, 5.2, 0.14], [tx, 9.8, tz - end * 1.25], teamBannerMat, false, false);
    }
  }

  // 4. Multi-tier spectator stands (3 stacked levels) + dense instanced multicoloured crowd
  const crowdTransforms = [];
  const crowdColors = [];
  const crowdPalette = [
    '#e8edf2', '#2684ff', '#f57a1f', '#e53935', '#f5c542',
    '#43a047', '#8e24aa', '#00acc1', '#ff7043', '#3949ab',
    '#fdd835', '#d81b60', '#90a4ae', '#6d4c41',
  ];

  const buildStandBank = (span, posX, posZ, rotY, tiers, depth, rise, baseH, tierOffsetZ = 0, aisleEvery = 14) => {
    const bank = new THREE.Group();
    bank.position.set(posX, 0, posZ);
    bank.rotation.y = rotY;
    group.add(bank);

    // Concrete retaining facade and safety railing along front edge
    box(bank, [span, baseH, 0.8], [0, baseH * 0.5, tierOffsetZ], materials.concreteDark, false, true);
    box(bank, [span, 0.2, 0.25], [0, baseH + 0.9, tierOffsetZ + 0.25], materials.steelLight, false, false);

    const worldMatrix = new THREE.Matrix4();
    const localPos = new THREE.Vector3();
    const quat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    const scale = new THREE.Vector3(1, 1, 1);

    for (let t = 0; t < tiers; t++) {
      const stepY = baseH + t * rise;
      const stepZ = tierOffsetZ + (t + 0.5) * depth;
      box(bank, [span, 0.95, depth + 0.1], [0, stepY - 0.45, stepZ], materials.concrete, false, true);
      // Lower riser fascia
      box(bank, [span, rise, 0.28], [0, stepY - rise * 0.5, stepZ - depth * 0.5], materials.concreteDark, false, false);

      // Populate dense crowd silhouettes along the row (leaving dark concrete stair aisles)
      const seatSpacing = 1.05;
      const seatCount = Math.floor((span - 2) / seatSpacing);
      for (let i = 0; i < seatCount; i++) {
        if (i % aisleEvery === 0) continue; // Stair aisle
        const seed = Math.sin(i * 17.3 + t * 31.7 + posX * 0.1 + posZ * 0.1) * 43758.5453;
        const frac = seed - Math.floor(seed);
        if (frac < 0.12) continue; // Occasional empty seat

        const lx = (i - (seatCount - 1) * 0.5) * seatSpacing;
        const ly = stepY + 0.55 + (frac - 0.5) * 0.18;
        const lz = stepZ + (frac - 0.5) * 0.22;

        localPos.set(lx, ly, lz).applyQuaternion(quat).add(bank.position);
        const hScale = 0.88 + frac * 0.36;
        scale.set(0.58, 0.92 * hScale, 0.54);
        worldMatrix.compose(localPos, quat, scale);
        crowdTransforms.push(worldMatrix.clone());

        const colorHex = crowdPalette[Math.floor(frac * crowdPalette.length) % crowdPalette.length];
        crowdColors.push(new THREE.Color(colorHex));
      }
    }

    // Back retaining wall behind the stand deck
    const totalDepth = tierOffsetZ + tiers * depth;
    const totalH = baseH + tiers * rise + 2.8;
    box(bank, [span + 1, totalH, 1.2], [0, totalH * 0.5, totalDepth + 0.6], materials.concreteDark, false, false);

    // Concourse railing along the rear edge
    box(bank, [span, 0.22, 0.22], [0, baseH + tiers * rise + 1.0, totalDepth - 0.15], materials.steelLight, false, false);

    // Upper fascia ribbon bar across the front of elevated decks
    if (baseH > 12) {
      box(bank, [span, 1.35, 0.35], [0, baseH - 0.7, tierOffsetZ - 0.45], materials.board, false, false);
    }

    // Ornamental dark green cypress trees on upper concourse planters
    if (baseH > 10) {
      const coneGeo = new THREE.ConeGeometry(1.15, 4.4, 7);
      const trunkGeo = new THREE.CylinderGeometry(0.2, 0.26, 1.4, 6);
      for (let tx = -span * 0.42; tx <= span * 0.42; tx += 12) {
        const treeX = tx;
        const treeY = baseH + tiers * rise;
        const treeZ = totalDepth - 0.9;
        const trunk = new THREE.Mesh(trunkGeo, materials.trunk);
        trunk.position.set(treeX, treeY + 0.7, treeZ);
        bank.add(trunk);
        const foliage = new THREE.Mesh(coneGeo, materials.foliage);
        foliage.position.set(treeX, treeY + 3.2, treeZ);
        bank.add(foliage);
      }
    }
  };

  // Lower bowl wrapping both sides & both ends
  buildStandBank(82, halfW + 4.8, 0, Math.PI * 0.5, 6, 2.0, 0.95, 5.8);
  buildStandBank(82, -(halfW + 4.8), 0, -Math.PI * 0.5, 6, 2.0, 0.95, 5.8);
  buildStandBank(52, 0, halfL + goalD + 4.2, 0, 6, 2.0, 0.95, 5.8);
  buildStandBank(52, 0, -(halfL + goalD + 4.2), Math.PI, 6, 2.0, 0.95, 5.8);

  // Mid tier overhanging deck on sides and behind goals
  buildStandBank(74, halfW + 10.5, 0, Math.PI * 0.5, 5, 1.9, 1.0, 14.5);
  buildStandBank(74, -(halfW + 10.5), 0, -Math.PI * 0.5, 5, 1.9, 1.0, 14.5);
  buildStandBank(46, 0, halfL + goalD + 9.5, 0, 5, 1.9, 1.0, 14.5);
  buildStandBank(46, 0, -(halfL + goalD + 9.5), Math.PI, 5, 1.9, 1.0, 14.5);

  // Upper grand tier crown sections framing the twin jumbotrons & skyline vista
  for (const end of [-1, 1]) {
    buildStandBank(34, 0, end * (halfL + goalD + 14.5), end > 0 ? 0 : Math.PI, 4, 1.8, 1.05, 22.8);
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      buildStandBank(28, sx * (halfW + 16.5), sz * 26, sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 4, 1.8, 1.05, 22.8);
    }
  }

  // Create single InstancedMesh for the entire spectator crowd (ultra-fast single draw call!)
  if (crowdTransforms.length > 0) {
    const personGeo = new THREE.BoxGeometry(1, 1, 1);
    crowdMesh = new THREE.InstancedMesh(personGeo, materials.seat, crowdTransforms.length);
    crowdMesh.name = 'stadium-crowd-instanced';
    for (let i = 0; i < crowdTransforms.length; i++) {
      crowdMesh.setMatrixAt(i, crowdTransforms[i]);
      crowdMesh.setColorAt(i, crowdColors[i]);
      crowdBaseMatrices.push(crowdTransforms[i]);
      crowdCountPerTier.push(i % 7);
    }
    crowdMesh.instanceMatrix.needsUpdate = true;
    crowdMesh.instanceColor.needsUpdate = true;
    group.add(crowdMesh);
  }

  // 5. Twin overhead digital jumbotrons (facing inward above each goal end)
  for (const end of [-1, 1]) {
    const boardGroup = new THREE.Group();
    boardGroup.position.set(0, 32.5, end * (halfL + goalD + 12));
    boardGroup.lookAt(0, 12, 0);
    box(boardGroup, [22, 11.2, 1.2], [0, 0, -0.7], materials.board, false, false);
    box(boardGroup, [22.8, 12, 0.5], [0, 0, -1.2], materials.steel, false, false);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(20.6, 10.0), materials.jumbotron);
    screen.position.z = 0.02;
    boardGroup.add(screen);
    // Support struts
    for (const sx of [-7, 7]) {
      box(boardGroup, [0.9, 10, 0.9], [sx, -9.5, -1.1], materials.steel, false, false);
    }
    group.add(boardGroup);
  }

  // 6. Grand sweeping diagonal steel dome arches & roof trusses (signature Metro Dome silhouette)
  for (const z of [-40, -18, 18, 40]) {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-halfW - 22, 4, z),
      new THREE.Vector3(0, 56, z),
      new THREE.Vector3(halfW + 22, 4, z),
    );
    const arch = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 52, 0.72, 10, false),
      materials.steelLight,
    );
    group.add(arch);

    const innerCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-halfW - 19, 4, z),
      new THREE.Vector3(0, 52.5, z),
      new THREE.Vector3(halfW + 19, 4, z),
    );
    group.add(new THREE.Mesh(new THREE.TubeGeometry(innerCurve, 52, 0.36, 8, false), materials.steel));
  }

  // Sweeping side cathedral V-ribs inspired by the sunlit central vista in reference images
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const sweep = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(sx * (halfW + 26), 0, sz * 4),
        new THREE.Vector3(sx * (halfW + 20), 28, sz * 26),
        new THREE.Vector3(sx * (halfW + 8), 58, sz * 64),
      );
      group.add(new THREE.Mesh(new THREE.TubeGeometry(sweep, 36, 1.35, 10, false), materials.frame));
    }
  }

  // 7. Original midfield sculptural monument outside the +X/-X central skyline gap
  for (const sx of [-1, 1]) {
    const mon = new THREE.Group();
    mon.name = `midfield-monument-${sx > 0 ? 'pos' : 'neg'}`;
    mon.position.set(sx * (halfW + 24), 0, 0);
    // Stepped pedestal base
    box(mon, [7.5, 12, 10], [0, 6, 0], materials.concreteDark, false, false);
    box(mon, [6.2, 5, 8], [0, 14.5, 0], materials.steel, false, false);
    // Abstract rising wing/trophy sculpture (original TurboBall orb-and-ring emblem!)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.55, 12, 32), materials.frame);
    ring.position.set(0, 22.5, 0);
    ring.rotation.y = Math.PI * 0.5;
    mon.add(ring);
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(2.3, 2), sx > 0 ? materials.teamBlue : materials.teamOrange);
    orb.position.set(0, 22.5, 0);
    mon.add(orb);
    // Accent light columns beside the pedestal
    for (const lz of [-6.5, 6.5]) {
      box(mon, [1.2, 16, 1.2], [0, 8, lz], materials.steel, false, false);
    }
    group.add(mon);
  }

  // 8. Corner floodlight towers & overhead stadium light bar arrays
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const p = new THREE.Vector3(sx * (halfW + 10), 30, sz * (halfL + goalD + 4));
      box(group, [1.1, p.y, 1.1], [p.x, p.y * 0.5, p.z], materials.steel, false, false);
      const head = new THREE.Group();
      head.position.copy(p);
      head.lookAt(0, 2, 0);
      box(head, [6.8, 2.8, 0.65], [0, 0, 0], materials.board, false, false);
      for (let r = -0.65; r <= 0.65; r += 1.3) {
        for (let c = -2.4; c <= 2.4; c += 1.2) {
          box(head, [0.95, 0.95, 0.16], [c, r, 0.36], materials.lamp, false, false);
        }
      }
      group.add(head);
      floodlightAnchors.push(p);
    }
  }

  // Hanging overhead light-bar gantries lining the upper sideline eaves
  for (const sx of [-1, 1]) {
    const lx = sx * (halfW - 1.5);
    box(group, [0.6, 0.6, 62], [lx, H + 4.8, 0], materials.steel, false, false);
    for (let z = -26; z <= 26; z += 13) {
      box(group, [0.45, 5.2, 0.45], [lx, H + 2.2, z], materials.steelLight, false, false);
      box(group, [1.1, 0.6, 6.2], [lx - sx * 0.4, H + 4.4, z], materials.lamp, false, false);
    }
  }

  // 9. Overhead cable spans with original geometric colorful pennants
  const pennantColors = [
    '#1b8cff', '#f57a1f', '#eef2ea', '#ffb238', '#38bdf8', '#22c55e', '#e11d48', '#a855f7',
  ];
  const pennantGeo = new THREE.PlaneGeometry(1.4, 2.1);
  for (const z of [-24, 24]) {
    const pLeft = new THREE.Vector3(-halfW, H + 1.4, z);
    const pMid = new THREE.Vector3(0, H - 0.8, z);
    const pRight = new THREE.Vector3(halfW, H + 1.4, z);
    const curve = new THREE.QuadraticBezierCurve3(pLeft, pMid, pRight);
    const pts = curve.getPoints(28);
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), materials.cable));

    const numFlags = 14;
    for (let f = 1; f < numFlags; f++) {
      const t = f / numFlags;
      const pt = curve.getPoint(t);
      const flagMat = new THREE.MeshStandardMaterial({
        color: pennantColors[(f + (z > 0 ? 3 : 0)) % pennantColors.length],
        roughness: 0.7,
        side: THREE.DoubleSide,
      });
      const pennant = new THREE.Mesh(pennantGeo, flagMat);
      pennant.position.set(pt.x, pt.y - 1.05, pt.z);
      group.add(pennant);
      animatedFlags.push({ mesh: pennant, baseZ: pennant.position.z, phase: f * 0.65 + z });
    }
  }

  let elapsed = 0;
  const update = (dt) => {
    elapsed += dt;
    // Gentle breeze sway on banners & pennants
    for (let i = 0; i < animatedFlags.length; i++) {
      const item = animatedFlags[i];
      item.mesh.rotation.x = Math.sin(elapsed * 2.4 + item.phase) * 0.09;
    }
  };

  return { group, floodlightAnchors, update };
}
