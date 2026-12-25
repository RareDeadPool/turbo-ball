import * as THREE from 'three';

/**
 * Builds one goal frame (front/back posts, crossbar, support bars), colored floor strip,
 * and net line geometry at end (+1 = +Z teamA, -1 = -Z teamB).
 */
export function createGoal(end, config, materials, box) {
  const { width: w, height: h, depth: d, postRadius: r } = config.goal;
  const front = (end * config.field.length) / 2;
  const back = front + end * d;
  const half = w / 2 + r;
  const team = end > 0 ? materials.teamA : materials.teamB;
  const goal = new THREE.Group();
  goal.name = end > 0 ? 'goal-plus-z' : 'goal-minus-z';
  const v = (x, y, z) => new THREE.Vector3(x, y, z);

  const tube = (a, b, material, radius) => {
    const dir = b.clone().sub(a);
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, dir.length(), 12),
      material,
    );
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(v(0, 1, 0), dir.normalize());
    mesh.castShadow = true;
    goal.add(mesh);
  };

  for (const x of [-half, half]) {
    tube(v(x, 0, front), v(x, h, front), team, r);
    tube(v(x, 0, back), v(x, h, back), materials.steel, r / 2);
    tube(v(x, h, front), v(x, h, back), materials.frame, r / 2);
  }
  tube(v(-half, h, front), v(half, h, front), team, r);
  tube(v(-half, h, back), v(half, h, back), materials.steel, r / 2);
  box(goal, [w, 0.04, d], [0, 0.02, front + (end * d) / 2], team, false);

  const points = [];
  const grid = (o, u, s) => {
    for (const [a, b] of [
      [u, s],
      [s, u],
    ]) {
      const n = Math.ceil(a.length() / 0.8);
      for (let i = 0; i <= n; i++) {
        const p = o.clone().addScaledVector(a, i / n);
        points.push(p, p.clone().add(b));
      }
    }
  };

  grid(v(-half, 0, back), v(half * 2, 0, 0), v(0, h, 0));
  grid(v(-half, h, front), v(half * 2, 0, 0), v(0, 0, end * d));
  grid(v(-half, 0, front), v(0, 0, end * d), v(0, h, 0));
  grid(v(half, 0, front), v(0, 0, end * d), v(0, h, 0));
  goal.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), materials.net));
  return goal;
}
