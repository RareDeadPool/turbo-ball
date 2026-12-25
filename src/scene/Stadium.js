import * as THREE from 'three';
import { createMaterials, createBoxFactory, disposeTree } from './Materials.js';
import { createField } from './Field.js';
import { createGoal } from './Goals.js';

/**
 * Full 3D stadium visual assembly (pitch, goals, walls/glass, stands, canopies,
 * overhead arch trusses, and floodlight towers). Visuals only — collision geometry
 * is built separately in PhysicsWorld.createArenaColliders().
 */
export class Stadium {
  constructor(config) {
    this.config = config;
    this.group = new THREE.Group();
    this.group.name = 'stadium';
    this.materials = createMaterials(config.colors);
    this.box = createBoxFactory();
    this.floodlightAnchors = [];

    const { width: W, length: L } = config.field;
    this.box(this.group, [W * 4, 0.2, L * 3], [0, -0.25, 0], this.materials.concrete, false);
    this.group.add(createField(config));
    for (const end of [-1, 1]) {
      this.group.add(createGoal(end, config, this.materials, this.box));
    }

    this.#walls();
    this.#stands();
    this.#roofAndTowers();
  }

  update(_dt) {
    // Reserved for animated stadium elements (screens, crowd, banners).
  }

  dispose() {
    disposeTree(this.group, Object.values(this.materials));
  }

  #walls() {
    const {
      field: { width: W, length: L },
      wall: { height: H, boardHeight: B },
      goal,
    } = this.config;
    const m = this.materials;
    const g = this.group;
    const box = this.box;
    const glass = H - B;
    const gy = B + glass / 2;

    for (const s of [-1, 1]) {
      const x = s * (W / 2 + 0.2);
      for (const e of [-1, 1]) {
        box(g, [0.4, B, L / 2], [x, B / 2, (e * L) / 4], m.board);
        box(g, [0.5, 0.18, L / 2], [x, B, (e * L) / 4], e > 0 ? m.teamA : m.teamB);
      }
      box(g, [0.1, glass, L], [x, gy, 0], m.glass, false);
      box(g, [0.4, 0.25, L], [x, H, 0], m.frame);
      for (let z = -L / 2; z <= L / 2; z += 8) {
        box(g, [0.4, glass, 0.18], [x, gy, z], m.steel);
      }
    }

    const seg = (W - goal.width) / 2;
    for (const e of [-1, 1]) {
      const z = e * (L / 2 + 0.2);
      const team = e > 0 ? m.teamA : m.teamB;
      for (const s of [-1, 1]) {
        const x = s * (goal.width / 2 + seg / 2);
        box(g, [seg, B, 0.4], [x, B / 2, z], m.board);
        box(g, [seg, 0.18, 0.5], [x, B, z], team);
        box(g, [seg, glass, 0.1], [x, gy, z], m.glass, false);
      }
      box(g, [goal.width, H - goal.height, 0.1], [0, (H + goal.height) / 2, z], m.glass, false);
      box(g, [W, 0.25, 0.4], [0, H, z], m.frame);
    }
  }

  #stands() {
    const {
      field: { width: W, length: L },
      goal,
      stands: s,
      colors: c,
    } = this.config;
    const x = W / 2 + s.setback;
    const z = L / 2 + goal.depth + s.setback;
    this.#stand(L, x, 0, Math.PI / 2, [c.canopy, c.steel], true);
    this.#stand(L, -x, 0, -Math.PI / 2, [c.canopy, c.steel], true);
    this.#stand(W, 0, z, 0, [c.teamA, c.canopy], false);
    this.#stand(W, 0, -z, Math.PI, [c.teamB, c.canopy], false);
  }

  // Local space: row runs along X and rises toward +Z, away from the pitch.
  #stand(span, x, z, rotation, palette, sideStand) {
    const { tiers, tierDepth, tierRise, baseHeight } = this.config.stands;
    const m = this.materials;
    const box = this.box;
    const stand = new THREE.Group();
    stand.position.set(x, 0, z);
    stand.rotation.y = rotation;
    this.group.add(stand);

    const perRow = Math.floor(span / 1.1);
    const seats = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.7, 0.7, 0.6),
      m.seat,
      perRow * tiers,
    );
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();

    for (let t = 0; t < tiers; t++) {
      const h = baseHeight + t * tierRise;
      const tz = (t + 0.5) * tierDepth;
      box(stand, [span, h, tierDepth], [0, h / 2, tz], m.concrete, false);
      for (let i = 0; i < perRow; i++) {
        const n = t * perRow + i;
        seats.setMatrixAt(
          n,
          matrix.makeTranslation((i - (perRow - 1) / 2) * 1.1, h + 0.35, tz),
        );
        seats.setColorAt(
          n,
          color.set(
            i % 14 === 0
              ? this.config.colors.concrete
              : palette[(Math.floor(i / 7) + t) % 2],
          ),
        );
      }
    }
    stand.add(seats);

    if (!sideStand) {
      return;
    }

    // Players' tunnel at halfway.
    box(stand, [7, 2.2, 0.3], [0, 1.1, -0.1], m.board);
    box(stand, [7.8, 0.35, 0.6], [0, 2.35, -0.1], m.frame);

    // Cantilever canopy, higher at the pitch side.
    const back = tiers * tierDepth;
    const top = baseHeight + tiers * tierRise + 5;
    const reach = back * 0.65;
    const tilt = Math.atan2(1.5, reach);
    const slope = Math.hypot(1.5, reach);
    box(stand, [span, 0.25, slope], [0, top + 0.75, back - reach / 2], m.canopy).rotation.x = tilt;
    for (let rx = -span / 2; rx <= span / 2; rx += 12) {
      box(stand, [0.5, top, 0.5], [rx, top / 2, back], m.steel);
      box(
        stand,
        [0.3, 0.6, slope + 0.6],
        [rx, top + 1.05, back - reach / 2],
        m.steel,
      ).rotation.x = tilt;
    }
  }

  #roofAndTowers() {
    const {
      field: { width: W, length: L },
      goal,
    } = this.config;
    const m = this.materials;
    const g = this.group;
    const box = this.box;

    // Overhead arched trusses give the arena its silhouette.
    for (const z of [-L / 3, 0, L / 3]) {
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-W / 2 - 15, 14, z),
        new THREE.Vector3(0, 48, z),
        new THREE.Vector3(W / 2 + 15, 14, z),
      );
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.35, 8), m.frame));
      for (const s of [-1, 1]) {
        box(g, [0.8, 14, 0.8], [s * (W / 2 + 15), 7, z], m.steel);
      }
    }

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const p = new THREE.Vector3(sx * (W / 2 + 8), 26, sz * (L / 2 + goal.depth + 6));
        box(g, [0.9, p.y, 0.9], [p.x, p.y / 2, p.z], m.steel);
        const head = new THREE.Group();
        head.position.copy(p);
        g.add(head);
        head.lookAt(0, 0, 0);
        box(head, [5, 2.6, 0.5], [0, 0, 0], m.board);
        for (let i = -1.5; i <= 1.5; i++) {
          box(head, [0.9, 1.9, 0.15], [i * 1.15, 0, 0.32], m.lamp, false);
        }
        this.floodlightAnchors.push(p);
      }
    }
  }
}
