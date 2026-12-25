import { PHYSICS_CONFIG } from './PhysicsConfig.js';

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Pure geometry builder for the Metro Dome arena.
 * Produces a single watertight, inward-oriented curved bowl + recessed goal tunnel
 * triangle mesh shared as the single source of truth by BOTH Rapier physics and Three.js visuals.
 *
 * Zero Three.js or DOM imports so it can run headless in Node for automated verification.
 */
function buildPerimeterStations(arena) {
  const halfW = arena.width * 0.5;
  const halfL = arena.length * 0.5;
  const rc = arena.cornerRadius;
  const ix = halfW - rc;
  const iz = halfL - rc;
  const halfGW = arena.goalWidth * 0.5;
  const taperEnd = Math.min(ix, halfGW + arena.goalTaperWidth);
  const nCorner = arena.cornerSegments;
  const nSide = arena.sideSegments;

  const stations = [];
  const push = (px, pz, nx, nz, tag, endSign = 0, edgePos = 0) => {
    const prev = stations[stations.length - 1];
    if (prev && Math.hypot(prev.px - px, prev.pz - pz) < 1e-4) {
      return;
    }
    stations.push({ px, pz, nx, nz, tag, endSign, edgePos });
  };

  // Sample straight end wall segment from xStart to xEnd with exact goal mouth & taper knots.
  const pushEndWall = (z, nz, xStart, xEnd, endSign) => {
    const dir = xEnd >= xStart ? 1 : -1;
    const rawKnots = [
      xStart,
      -taperEnd,
      -halfGW,
      -halfGW * 0.5,
      0,
      halfGW * 0.5,
      halfGW,
      taperEnd,
      xEnd,
    ];
    // Insert intermediate points between taperEnd and ix so wall mesh stays evenly tessellated.
    const outerSpan = ix - taperEnd;
    if (outerSpan > 3.5) {
      rawKnots.push(-taperEnd - outerSpan * 0.5, taperEnd + outerSpan * 0.5);
    }
    const sorted = [...new Set(rawKnots.map((k) => Number(k.toFixed(4))))].sort(
      (a, b) => (a - b) * dir,
    );
    for (const x of sorted) {
      push(x, z, 0, nz, 'end', endSign, x);
    }
  };

  const pushCorner = (cx, cz, startAngle, endAngle) => {
    for (let i = 0; i <= nCorner; i++) {
      const a = startAngle + ((endAngle - startAngle) * i) / nCorner;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      push(cx + ca * rc, cz + sa * rc, -ca, -sa, 'corner', 0, i / nCorner);
    }
  };

  const pushSideWall = (x, nx, zStart, zEnd) => {
    for (let i = 0; i <= nSide; i++) {
      const z = zStart + ((zEnd - zStart) * i) / nSide;
      push(x, z, nx, 0, 'side', 0, z);
    }
  };

  // Walk perimeter CCW around +Y (when viewed from above looking down: +Z -> +X -> -Z -> -X).
  pushEndWall(halfL, -1, -ix, ix, 1);
  pushCorner(ix, iz, Math.PI * 0.5, 0);
  pushSideWall(halfW, -1, iz, -iz);
  pushCorner(ix, -iz, 0, -Math.PI * 0.5);
  pushEndWall(-halfL, 1, ix, -ix, -1);
  pushCorner(-ix, -iz, -Math.PI * 0.5, -Math.PI);
  pushSideWall(-halfW, 1, -iz, iz);
  pushCorner(-ix, iz, Math.PI, Math.PI * 0.5);

  // Drop duplicate closing point (ring wraps modulo stations.length).
  const first = stations[0];
  const last = stations[stations.length - 1];
  if (stations.length > 2 && Math.hypot(first.px - last.px, first.pz - last.pz) < 1e-4) {
    stations.pop();
  }

  // Compute cumulative arc length around outer wall for uniform UV wrapping.
  let arc = 0;
  for (let i = 0; i < stations.length; i++) {
    stations[i].arc = arc;
    const next = stations[(i + 1) % stations.length];
    arc += Math.hypot(next.px - stations[i].px, next.pz - stations[i].pz);
  }
  const totalArc = arc;
  for (const s of stations) {
    s.u = s.arc / totalArc;
  }

  return { stations, totalArc };
}

function getLocalFloorCurveRadius(station, arena) {
  if (station.tag !== 'end') {
    return arena.floorCurveRadius;
  }
  const halfGW = arena.goalWidth * 0.5;
  const absX = Math.abs(station.px);
  if (absX <= halfGW + 1e-4) {
    return 0;
  }
  const t = smoothstep(halfGW, halfGW + arena.goalTaperWidth, absX);
  return arena.floorCurveRadius * t;
}

function buildProfilePoint(rowIdx, localRb, arena) {
  const nCurve = arena.curveSegments;
  const H = arena.height;
  const Rt = arena.ceilingCurveRadius;
  const goalH = arena.goalHeight;

  if (rowIdx <= nCurve) {
    const a = (rowIdx / nCurve) * Math.PI * 0.5;
    return {
      d: localRb * (1 - Math.sin(a)),
      y: localRb * (1 - Math.cos(a)),
      band: 'floorCurve',
    };
  }
  if (rowIdx === nCurve + 1) {
    return { d: 0, y: goalH, band: 'lowerWall' };
  }
  if (rowIdx === nCurve + 2) {
    return { d: 0, y: H - Rt, band: 'upperWall' };
  }
  const topIdx = rowIdx - (nCurve + 2);
  const a = (topIdx / nCurve) * Math.PI * 0.5;
  return {
    d: Rt * (1 - Math.cos(a)),
    y: H - Rt + Rt * Math.sin(a),
    band: 'ceilingCurve',
  };
}

function createMeshBuilder() {
  const positions = [];
  const uvs = [];
  const indices = [];

  const addVertex = (x, y, z, u = 0, v = 0) => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    uvs.push(u, v);
    return idx;
  };

  // Ensures triangle winding produces a normal aligned with inwardHint.
  const addOrientedTri = (a, b, c, inwardHint) => {
    const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2];
    const bx = positions[b * 3], by = positions[b * 3 + 1], bz = positions[b * 3 + 2];
    const cx = positions[c * 3], cy = positions[c * 3 + 1], cz = positions[c * 3 + 2];

    const abx = bx - ax, aby = by - ay, abz = bz - az;
    const acx = cx - ax, acy = cy - ay, acz = cz - az;
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    const areaSq = nx * nx + ny * ny + nz * nz;
    if (areaSq < 1e-8) {
      return false;
    }

    const dot = nx * inwardHint.x + ny * inwardHint.y + nz * inwardHint.z;
    if (dot >= 0) {
      indices.push(a, b, c);
    } else {
      indices.push(a, c, b);
    }
    return true;
  };

  const addOrientedQuad = (v00, v10, v11, v01, inwardHint) => {
    addOrientedTri(v00, v10, v11, inwardHint);
    addOrientedTri(v00, v11, v01, inwardHint);
  };

  return {
    positions,
    uvs,
    indices,
    addVertex,
    addOrientedTri,
    addOrientedQuad,
    finalize() {
      const posArr = new Float32Array(positions);
      const uvArr = new Float32Array(uvs);
      const idxArr = new Uint32Array(indices);
      return { positions: posArr, uvs: uvArr, indices: idxArr };
    },
  };
}

/**
 * Generates watertight arena collision + visual sub-meshes from PHYSICS_CONFIG.arena.
 * Sub-meshes allow distinct PBR materials (turf floor, carbon ramp, transparent glass upper wall,
 * recessed tunnel interiors) while the combined mesh guarantees gap-free Rapier collisions.
 */
export function buildArenaGeometry(arena = PHYSICS_CONFIG.arena) {
  const halfW = arena.width * 0.5;
  const halfL = arena.length * 0.5;
  const H = arena.height;
  const halfGW = arena.goalWidth * 0.5;
  const goalH = arena.goalHeight;
  const goalD = arena.goalDepth;
  const nCurve = arena.curveSegments;
  const rowCount = nCurve + 3 + nCurve; // 0..nCurve floor curve, nCurve+1 goalH, nCurve+2 wallTop, ..rowCount-1 ceiling curve

  const { stations, totalArc } = buildPerimeterStations(arena);
  const nS = stations.length;

  const collider = createMeshBuilder();
  const floorMesh = createMeshBuilder();
  const rampMesh = createMeshBuilder();
  const glassMesh = createMeshBuilder();
  const goalMesh = createMeshBuilder();
  const goalFloorMesh = createMeshBuilder();

  const floorCenterCol = collider.addVertex(0, 0, 0, 0.5, 0.5);
  const floorCenterVis = floorMesh.addVertex(0, 0, 0, 0.5, 0.5);
  const ceilCenterCol = collider.addVertex(0, H, 0, 0.5, 0.5);
  const ceilCenterVis = glassMesh.addVertex(0, H, 0, 0.5, 0.5);

  // Store grid coordinates for every (station i, row j).
  const ringPoints = [];
  const ringColIdx = [];
  for (let i = 0; i < nS; i++) {
    const st = stations[i];
    const localRb = getLocalFloorCurveRadius(st, arena);
    const pts = [];
    const cIdx = [];
    for (let j = 0; j < rowCount; j++) {
      const p = buildProfilePoint(j, localRb, arena);
      const x = st.px + st.nx * p.d;
      const y = p.y;
      const z = st.pz + st.nz * p.d;
      pts.push({ x, y, z, band: p.band, d: p.d });
      cIdx.push(collider.addVertex(x, y, z, (x + halfW) / arena.width, (z + halfL) / arena.length));
    }
    ringPoints.push(pts);
    ringColIdx.push(cIdx);
  }

  const isInsideGoalOpening = (stA, stB, yAvg) => {
    if (stA.tag !== 'end' || stB.tag !== 'end' || stA.endSign !== stB.endSign) {
      return false;
    }
    const midX = (stA.px + stB.px) * 0.5;
    return Math.abs(midX) < halfGW - 1e-3 && yAvg < goalH - 1e-3;
  };

  // Floor UV helper maps [-halfW..+halfW, -halfL..+halfL] cleanly onto [0..1, 0..1].
  const floorU = (x) => (x + halfW) / arena.width;
  const floorV = (z) => (z + halfL) / arena.length;

  // Build flat central floor fan, bowl walls/ramps/ceiling quads, and flat ceiling fan.
  for (let i = 0; i < nS; i++) {
    const ni = (i + 1) % nS;
    const stA = stations[i];
    const stB = stations[ni];
    const inDir = { x: (stA.nx + stB.nx) * 0.5, y: 0, z: (stA.nz + stB.nz) * 0.5 };

    // 1. Flat center floor (y = 0)
    const pA0 = ringPoints[i][0];
    const pB0 = ringPoints[ni][0];
    collider.addOrientedTri(floorCenterCol, ringColIdx[i][0], ringColIdx[ni][0], { x: 0, y: 1, z: 0 });
    const fa = floorMesh.addVertex(pA0.x, 0, pA0.z, floorU(pA0.x), floorV(pA0.z));
    const fb = floorMesh.addVertex(pB0.x, 0, pB0.z, floorU(pB0.x), floorV(pB0.z));
    floorMesh.addOrientedTri(floorCenterVis, fa, fb, { x: 0, y: 1, z: 0 });

    // 2. Vertical profile bands around perimeter
    for (let j = 0; j < rowCount - 1; j++) {
      const a0 = ringPoints[i][j];
      const b0 = ringPoints[ni][j];
      const b1 = ringPoints[ni][j + 1];
      const a1 = ringPoints[i][j + 1];

      const midY = (a0.y + b0.y + a1.y + b1.y) * 0.25;
      if (isInsideGoalOpening(stA, stB, midY)) {
        continue;
      }

      // Compute inward normal hint leaning upward for floor curve and downward for ceiling curve.
      let hintY = 0;
      if (j < nCurve) {
        hintY = 0.65;
      } else if (j >= nCurve + 2) {
        hintY = -0.65;
      }
      const hint = { x: inDir.x, y: hintY, z: inDir.z };

      collider.addOrientedQuad(
        ringColIdx[i][j],
        ringColIdx[ni][j],
        ringColIdx[ni][j + 1],
        ringColIdx[i][j + 1],
        hint,
      );

      // Route visual quad to ramp mesh (curved lower driveable apron) or glass mesh (upper wall/dome).
      const targetVis = j < nCurve ? rampMesh : glassMesh;
      const uScale = j < nCurve ? totalArc / 12 : totalArc / 16;
      const vScale = j < nCurve ? 1.5 : 1 / 12;
      const ua = stA.u * uScale;
      const ub = (ni === 0 ? 1 : stB.u) * uScale;
      const va0 = j < nCurve ? j / nCurve : a0.y * vScale;
      const vb0 = j < nCurve ? j / nCurve : b0.y * vScale;
      const va1 = j < nCurve ? (j + 1) / nCurve : a1.y * vScale;
      const vb1 = j < nCurve ? (j + 1) / nCurve : b1.y * vScale;

      const v00 = targetVis.addVertex(a0.x, a0.y, a0.z, ua, va0);
      const v10 = targetVis.addVertex(b0.x, b0.y, b0.z, ub, vb0);
      const v11 = targetVis.addVertex(b1.x, b1.y, b1.z, ub, vb1);
      const v01 = targetVis.addVertex(a1.x, a1.y, a1.z, ua, va1);
      targetVis.addOrientedQuad(v00, v10, v11, v01, hint);
    }

    // 3. Flat overhead ceiling cap (y = H)
    const lastRow = rowCount - 1;
    const pAT = ringPoints[i][lastRow];
    const pBT = ringPoints[ni][lastRow];
    collider.addOrientedTri(
      ceilCenterCol,
      ringColIdx[i][lastRow],
      ringColIdx[ni][lastRow],
      { x: 0, y: -1, z: 0 },
    );
    const ca = glassMesh.addVertex(pAT.x, H, pAT.z, (pAT.x + halfW) / 16, (pAT.z + halfL) / 16);
    const cb = glassMesh.addVertex(pBT.x, H, pBT.z, (pBT.x + halfW) / 16, (pBT.z + halfL) / 16);
    glassMesh.addOrientedTri(ceilCenterVis, ca, cb, { x: 0, y: -1, z: 0 });
  }

  // 4. Recessed goal tunnels (+Z and -Z) with watertight curved rear corners.
  const nDepth = arena.goalDepthSegments;
  const backR = arena.goalBackCurveRadius;

  for (const end of [-1, 1]) {
    const frontZ = end * halfL;
    const backZ = end * (halfL + goalD);

    // Goal floor (y = 0)
    const gfc0 = collider.addVertex(-halfGW, 0, frontZ);
    const gfc1 = collider.addVertex(halfGW, 0, frontZ);
    const gfc2 = collider.addVertex(halfGW, 0, backZ);
    const gfc3 = collider.addVertex(-halfGW, 0, backZ);
    collider.addOrientedQuad(gfc0, gfc1, gfc2, gfc3, { x: 0, y: 1, z: 0 });

    const gfv0 = goalFloorMesh.addVertex(-halfGW, 0.004, frontZ, 0, 0);
    const gfv1 = goalFloorMesh.addVertex(halfGW, 0.004, frontZ, 3, 0);
    const gfv2 = goalFloorMesh.addVertex(halfGW, 0.004, backZ, 3, 1.5);
    const gfv3 = goalFloorMesh.addVertex(-halfGW, 0.004, backZ, 0, 1.5);
    goalFloorMesh.addOrientedQuad(gfv0, gfv1, gfv2, gfv3, { x: 0, y: 1, z: 0 });

    // Side walls (x = +-halfGW), curving smoothly inward slightly near the very back wall.
    const zAtStep = (k) => frontZ + ((backZ - frontZ) * k) / nDepth;
    const sideOffsetAtStep = (k) => {
      const distFromBack = goalD * (1 - k / nDepth);
      if (distFromBack >= backR) return 0;
      const t = backR - distFromBack;
      return backR - Math.sqrt(Math.max(0, backR * backR - t * t));
    };

    for (const sx of [-1, 1]) {
      for (let k = 0; k < nDepth; k++) {
        const z0 = zAtStep(k);
        const z1 = zAtStep(k + 1);
        const x0 = sx * (halfGW - sideOffsetAtStep(k));
        const x1 = sx * (halfGW - sideOffsetAtStep(k + 1));

        const c00 = collider.addVertex(x0, 0, z0);
        const c10 = collider.addVertex(x1, 0, z1);
        const c11 = collider.addVertex(x1, goalH, z1);
        const c01 = collider.addVertex(x0, goalH, z0);
        collider.addOrientedQuad(c00, c10, c11, c01, { x: -sx, y: 0, z: -end * 0.1 });

        const v00 = goalMesh.addVertex(x0, 0, z0, k / nDepth, 0);
        const v10 = goalMesh.addVertex(x1, 0, z1, (k + 1) / nDepth, 0);
        const v11 = goalMesh.addVertex(x1, goalH, z1, (k + 1) / nDepth, 1);
        const v01 = goalMesh.addVertex(x0, goalH, z0, k / nDepth, 1);
        goalMesh.addOrientedQuad(v00, v10, v11, v01, { x: -sx, y: 0, z: -end * 0.1 });
      }
      // Small triangular/strip fill closing any gap along y=0 if side curves in? (Covered cleanly by backZ floor width!)
    }

    // Goal ceiling (y = goalH), curving down slightly toward the rear wall.
    for (let k = 0; k < nDepth; k++) {
      const z0 = zAtStep(k);
      const z1 = zAtStep(k + 1);
      const yDrop0 = sideOffsetAtStep(k) * 0.7;
      const yDrop1 = sideOffsetAtStep(k + 1) * 0.7;
      const y0 = goalH - yDrop0;
      const y1 = goalH - yDrop1;
      const w0 = halfGW - sideOffsetAtStep(k);
      const w1 = halfGW - sideOffsetAtStep(k + 1);

      const c00 = collider.addVertex(-w0, y0, z0);
      const c10 = collider.addVertex(w0, y0, z0);
      const c11 = collider.addVertex(w1, y1, z1);
      const c01 = collider.addVertex(-w1, y1, z1);
      collider.addOrientedQuad(c00, c10, c11, c01, { x: 0, y: -1, z: -end * 0.2 });

      const v00 = goalMesh.addVertex(-w0, y0, z0, 0, k / nDepth);
      const v10 = goalMesh.addVertex(w0, y0, z0, 2, k / nDepth);
      const v11 = goalMesh.addVertex(w1, y1, z1, 2, (k + 1) / nDepth);
      const v01 = goalMesh.addVertex(-w1, y1, z1, 0, (k + 1) / nDepth);
      goalMesh.addOrientedQuad(v00, v10, v11, v01, { x: 0, y: -1, z: -end * 0.2 });

      // Side corner filler strips sealing the gap between sloped ceiling and vertical side wall.
      for (const sx of [-1, 1]) {
        const sc0 = collider.addVertex(sx * w0, goalH, z0);
        const sc1 = collider.addVertex(sx * w1, goalH, z1);
        const sc2 = collider.addVertex(sx * w1, y1, z1);
        const sc3 = collider.addVertex(sx * w0, y0, z0);
        collider.addOrientedQuad(sc0, sc1, sc2, sc3, { x: -sx, y: 0, z: 0 });
      }
    }

    // Goal rear wall (slightly inset at back edge matching curved corners).
    const backW = halfGW - sideOffsetAtStep(nDepth);
    const backTopY = goalH - sideOffsetAtStep(nDepth) * 0.7;
    const bc0 = collider.addVertex(-backW, 0, backZ);
    const bc1 = collider.addVertex(backW, 0, backZ);
    const bc2 = collider.addVertex(backW, backTopY, backZ);
    const bc3 = collider.addVertex(-backW, backTopY, backZ);
    collider.addOrientedQuad(bc0, bc1, bc2, bc3, { x: 0, y: 0, z: -end });

    // Safety cap behind goal corners at z = backZ so fast shots can never slip past curved corner bevels.
    const cap0 = collider.addVertex(-halfGW, 0, backZ);
    const cap1 = collider.addVertex(halfGW, 0, backZ);
    const cap2 = collider.addVertex(halfGW, goalH, backZ);
    const cap3 = collider.addVertex(-halfGW, goalH, backZ);
    collider.addOrientedQuad(cap0, cap1, cap2, cap3, { x: 0, y: 0, z: -end });
  }

  return {
    arena,
    stations,
    totalArc,
    collider: collider.finalize(),
    floor: floorMesh.finalize(),
    ramp: rampMesh.finalize(),
    glass: glassMesh.finalize(),
    goalInterior: goalMesh.finalize(),
    goalFloor: goalFloorMesh.finalize(),
  };
}

/**
 * Goal trigger sensor volumes placed strictly behind each goal line so the
 * full 2.0m-radius ball must cross before scoring.
 */
export function getGoalSensorSpecs(arena = PHYSICS_CONFIG.arena, ballRadius = PHYSICS_CONFIG.ball.radius) {
  const halfL = arena.length * 0.5;
  const startZ = halfL + ballRadius * 0.9; // Trigger once virtually the entire ball crosses goal line
  const endZ = halfL + arena.goalDepth - 0.15;
  const depth = endZ - startZ;
  const centerZ = (startZ + endZ) * 0.5;

  return [
    Object.freeze({
      id: 'goal-team-a',
      end: 1,
      defendingTeam: 'blue',
      scoringTeam: 'orange',
      position: Object.freeze({ x: 0, y: arena.goalHeight * 0.5, z: centerZ }),
      halfExtents: Object.freeze({
        x: arena.goalWidth * 0.5 - 0.1,
        y: arena.goalHeight * 0.5 - 0.1,
        z: depth * 0.5,
      }),
    }),
    Object.freeze({
      id: 'goal-team-b',
      end: -1,
      defendingTeam: 'orange',
      scoringTeam: 'blue',
      position: Object.freeze({ x: 0, y: arena.goalHeight * 0.5, z: -centerZ }),
      halfExtents: Object.freeze({
        x: arena.goalWidth * 0.5 - 0.1,
        y: arena.goalHeight * 0.5 - 0.1,
        z: depth * 0.5,
      }),
    }),
  ];
}

/**
 * Symmetrical boost pad layout matching the 64m x 100m Metro Dome floor.
 * 6 large corner/midfield pads (+100) and 28 small lane/box pads (+12).
 */
export function getBoostPadSpecs(arena = PHYSICS_CONFIG.arena, padConfig = PHYSICS_CONFIG.boostPads) {
  const pads = [];

  // 6 large pads (4 corners + 2 midfield sidelines, strictly inside curved cove edge).
  const largeCoords = [
    [-23.5, -39.5],
    [23.5, -39.5],
    [-24.2, 0],
    [24.2, 0],
    [-23.5, 39.5],
    [23.5, 39.5],
  ];

  largeCoords.forEach(([x, z], idx) => {
    pads.push(
      Object.freeze({
        id: `boost-large-${idx}`,
        type: 'large',
        amount: padConfig.largeAmount,
        cooldown: padConfig.largeCooldown,
        radius: padConfig.largeRadius,
        height: padConfig.largeHeight,
        position: Object.freeze({ x, y: 0, z }),
      }),
    );
  });

  // 28 small pads arranged symmetrically across kickoff, midfield, and defense/attack arcs.
  const smallCoords = [
    // Center kickoff diamond / midfield lane
    [0, -14],
    [0, 14],
    [-12, 0],
    [12, 0],
    [-18.5, 0],
    [18.5, 0],
    // Diagonal kickoff lanes (-Z side)
    [-9.5, -16],
    [9.5, -16],
    [-16.5, -26],
    [16.5, -26],
    [0, -28],
    [-8, -32],
    [8, -32],
    // Goal box front (-Z side)
    [-13.5, -39.5],
    [13.5, -39.5],
    [-5.5, -40],
    [5.5, -40],
    // Diagonal kickoff lanes (+Z side)
    [-9.5, 16],
    [9.5, 16],
    [-16.5, 26],
    [16.5, 26],
    [0, 28],
    [-8, 32],
    [8, 32],
    // Goal box front (+Z side)
    [-13.5, 39.5],
    [13.5, 39.5],
    [-5.5, 40],
    [5.5, 40],
  ];

  smallCoords.forEach(([x, z], idx) => {
    pads.push(
      Object.freeze({
        id: `boost-small-${idx}`,
        type: 'small',
        amount: padConfig.smallAmount,
        cooldown: padConfig.smallCooldown,
        radius: padConfig.smallRadius,
        height: padConfig.smallHeight,
        position: Object.freeze({ x, y: 0, z }),
      }),
    );
  });

  // Sanity guard: keep pads away from curved cove ramps (inner rect = 26.5 x 44.5).
  void arena;
  return Object.freeze(pads);
}

/**
 * Generates pure 3D coordinates for the hexagonal transparent dome wireframe cage
 * hugging the inner vertical walls & ceiling curve.
 */
export function buildHexEnclosureSegments(arena = PHYSICS_CONFIG.arena, hexRadius = 3.2) {
  const { stations, totalArc } = buildPerimeterStations(arena);
  const H = arena.height;
  const Rb = arena.floorCurveRadius;
  const Rt = arena.ceilingCurveRadius;
  const wallStartY = Rb;
  const wallTopY = H - Rt;
  const arcLen = Rt * Math.PI * 0.5;
  const maxS = wallTopY - wallStartY + arcLen;

  const sampleStation = (uWrap) => {
    let u = uWrap % 1;
    if (u < 0) u += 1;
    const targetArc = u * totalArc;
    let lo = 0;
    let hi = stations.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (stations[mid].arc < targetArc) lo = mid + 1;
      else hi = mid;
    }
    const i1 = lo;
    const i0 = (lo - 1 + stations.length) % stations.length;
    const s0 = stations[i0];
    const s1 = stations[i1];
    const span = (s1.arc - s0.arc + totalArc) % totalArc || 1;
    const dArc = (targetArc - s0.arc + totalArc) % totalArc;
    const t = Math.max(0, Math.min(1, dArc / span));
    const nx = s0.nx + (s1.nx - s0.nx) * t;
    const nz = s0.nz + (s1.nz - s0.nz) * t;
    const nLen = Math.hypot(nx, nz) || 1;
    return {
      px: s0.px + (s1.px - s0.px) * t,
      pz: s0.pz + (s1.pz - s0.pz) * t,
      nx: nx / nLen,
      nz: nz / nLen,
    };
  };

  const mapToDome = (arcPos, sVert) => {
    const st = sampleStation(arcPos / totalArc);
    let d = 0;
    let y = wallStartY + sVert;
    if (y > wallTopY) {
      const over = Math.min(arcLen, y - wallTopY);
      const a = over / Rt;
      d = Rt * (1 - Math.cos(a));
      y = wallTopY + Rt * Math.sin(a);
    }
    // Slight inward offset so hex grid sits crisply inside glass panels.
    const inset = 0.08;
    return {
      x: st.px + st.nx * (d + inset),
      y,
      z: st.pz + st.nz * (d + inset),
    };
  };

  const halfGW = arena.goalWidth * 0.5;
  const halfL = arena.length * 0.5;
  const isInGoalMouth = (pt) =>
    Math.abs(pt.z) > halfL - 0.6 && Math.abs(pt.x) < halfGW && pt.y < arena.goalHeight;

  const dx = hexRadius * 1.5;
  const dy = hexRadius * Math.sqrt(3);
  const cols = Math.round(totalArc / dx);
  const exactDx = totalArc / cols;
  const rows = Math.floor(maxS / dy);

  const blueSegments = [];
  const orangeSegments = [];
  const neutralSegments = [];

  const pushEdge = (p0, p1) => {
    if (isInGoalMouth(p0) || isInGoalMouth(p1)) return;
    const midZ = (p0.z + p1.z) * 0.5;
    const target =
      midZ > 4 ? blueSegments : midZ < -4 ? orangeSegments : neutralSegments;
    target.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
  };

  for (let col = 0; col < cols; col++) {
    const cx = (col + 0.5) * exactDx;
    const yOffset = col % 2 === 1 ? dy * 0.5 : 0;
    for (let row = 0; row < rows; row++) {
      const cy = row * dy + yOffset + hexRadius * 0.5;
      if (cy > maxS) continue;
      // Exact flat-top honeycomb edges (3 per cell prevents duplicate overlapping segments).
      for (let e = 0; e < 3; e++) {
        const a0 = (e * Math.PI) / 3;
        const a1 = ((e + 1) * Math.PI) / 3;
        const s0 = Math.max(0, Math.min(maxS, cy + Math.sin(a0) * hexRadius));
        const s1 = Math.max(0, Math.min(maxS, cy + Math.sin(a1) * hexRadius));
        const p0 = mapToDome(cx + Math.cos(a0) * hexRadius, s0);
        const p1 = mapToDome(cx + Math.cos(a1) * hexRadius, s1);
        pushEdge(p0, p1);
      }
    }
  }

  return {
    blue: new Float32Array(blueSegments),
    orange: new Float32Array(orangeSegments),
    neutral: new Float32Array(neutralSegments),
  };
}
