import * as THREE from 'three';
import { disposeObject } from '../utils/disposeObject.js';

/**
 * Temporary stadium ground representation matching the physics floor plane at y = 0.
 * Replace geometry, materials, walls, stands, and props here without touching physics.
 */
export class Stadium {
  constructor(config) {
    this.config = config;
    this.group = new THREE.Group();
    this.group.name = 'stadium';

    const groundGeometry = new THREE.PlaneGeometry(config.width, config.depth);
    const groundMaterial = new THREE.MeshStandardMaterial({
      color: config.surfaceColor,
      roughness: 0.9,
      metalness: 0.05,
    });

    this.groundMesh = new THREE.Mesh(groundGeometry, groundMaterial);
    this.groundMesh.name = 'stadium-ground-mesh';
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.position.y = 0;
    this.groundMesh.receiveShadow = true;
    this.group.add(this.groundMesh);

    const gridSize = Math.max(config.width, config.depth);
    this.gridHelper = new THREE.GridHelper(
      gridSize,
      config.gridDivisions,
      config.gridMajorColor,
      config.gridMinorColor,
    );
    this.gridHelper.name = 'stadium-verification-grid';
    this.gridHelper.position.y = 0.01;
    this.group.add(this.gridHelper);
  }

  update(_dt) {
    // Reserved for animated stadium elements (jumbotrons, crowd, goal lighting).
  }

  dispose() {
    disposeObject(this.group);
    this.group.clear();
  }
}
