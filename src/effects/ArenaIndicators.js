import * as THREE from 'three';

/**
 * Rocket League-style visual grounding & spatial readability indicators:
 * - Pulsing ball drop-target ring projected onto the turf beneath the ball (scales with height!)
 * - Soft radial ground contact shadows directly beneath the ball and both vehicles
 * - Subtle floating team chevron markers above cars so opponents are readable across the 100m dome
 */
function createContactShadowTexture() {
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(S / 2, S / 2, 4, S / 2, S / 2, S / 2);
  grad.addColorStop(0, 'rgba(3, 5, 7, 0.94)');
  grad.addColorStop(0.45, 'rgba(4, 6, 8, 0.72)');
  grad.addColorStop(0.75, 'rgba(6, 8, 10, 0.25)');
  grad.addColorStop(1, 'rgba(6, 8, 10, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);
  return new THREE.CanvasTexture(canvas);
}

export class ArenaIndicators {
  constructor(ballRadius = 2.0) {
    this.group = new THREE.Group();
    this.group.name = 'arena-indicators';
    this.ballRadius = ballRadius;
    this._shadowTex = createContactShadowTexture();

    // 1. Ball ground drop ring (white outer ring + inner shrinking dot showing exact landing radius)
    const ringGeo = new THREE.RingGeometry(ballRadius * 0.88, ballRadius * 1.05, 48);
    ringGeo.rotateX(-Math.PI * 0.5);
    this._ringMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    this.ballRing = new THREE.Mesh(ringGeo, this._ringMat);
    this.ballRing.position.y = 0.04;
    this.group.add(this.ballRing);

    const innerGeo = new THREE.CircleGeometry(ballRadius * 0.86, 36);
    innerGeo.rotateX(-Math.PI * 0.5);
    this._innerMat = new THREE.MeshBasicMaterial({
      color: '#ffb238',
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.ballInner = new THREE.Mesh(innerGeo, this._innerMat);
    this.ballInner.position.y = 0.035;
    this.group.add(this.ballInner);

    // 2. Soft ground contact shadows (ball + 2 cars)
    const makeShadow = (w, d, opacity) => {
      const g = new THREE.PlaneGeometry(w, d);
      g.rotateX(-Math.PI * 0.5);
      const m = new THREE.MeshBasicMaterial({
        map: this._shadowTex,
        transparent: true,
        opacity,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.position.y = 0.025;
      this.group.add(mesh);
      return mesh;
    };

    this.ballShadow = makeShadow(ballRadius * 2.35, ballRadius * 2.35, 0.84);
    this.blueShadow = makeShadow(2.55, 4.95, 0.88);
    this.orangeShadow = makeShadow(2.55, 4.95, 0.88);

    // 3. Subtle floating team chevron above opponent (and subtle cyan pip above player)
    const chevGeo = new THREE.ConeGeometry(0.45, 0.72, 4);
    chevGeo.rotateX(Math.PI);
    this.orangeChevron = new THREE.Mesh(
      chevGeo,
      new THREE.MeshBasicMaterial({ color: '#ff6038', transparent: true, opacity: 0.88 }),
    );
    this.blueChevron = new THREE.Mesh(
      chevGeo.clone(),
      new THREE.MeshBasicMaterial({ color: '#4eb2ff', transparent: true, opacity: 0.7 }),
    );
    this.group.add(this.orangeChevron, this.blueChevron);
  }

  update(ballPos, blueCar, orangeCar, dt = 0.016, elapsed = 0) {
    void dt;
    // Ball projection ring & shadow
    const ballHeight = Math.max(0, ballPos.y - this.ballRadius);
    const inAir = ballHeight > 0.35;
    this.ballRing.visible = true;
    this.ballInner.visible = inAir;
    this.ballRing.position.set(ballPos.x, 0.04, ballPos.z);
    this.ballInner.position.set(ballPos.x, 0.035, ballPos.z);

    const pulse = 1 + Math.sin(elapsed * 6) * 0.02;
    this.ballRing.scale.setScalar(Math.min(1.45, 1 + ballHeight * 0.03) * pulse);
    this._ringMat.opacity = Math.min(0.85, 0.35 + (inAir ? 0.35 : 0.05));
    const innerScale = Math.max(0.18, 1 - ballHeight / 20);
    this.ballInner.scale.setScalar(innerScale);
    this._innerMat.opacity = Math.min(0.32, ballHeight * 0.03);

    this.ballShadow.position.set(ballPos.x, 0.025, ballPos.z);
    const bShadowS = Math.max(0.45, 1 - ballHeight / 26);
    this.ballShadow.scale.setScalar(bShadowS);
    this.ballShadow.material.opacity = Math.max(0.14, 0.74 - ballHeight * 0.035);

    // Car contact shadows (follow XZ when near pitch, fade with height)
    const updateCarShadow = (shadow, car, chev) => {
      if (!car) return;
      const p = car.mesh.position;
      const h = Math.max(0, p.y - 0.78);
      shadow.position.set(p.x, 0.024, p.z);
      const q = car.mesh.quaternion;
      const yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z));
      shadow.rotation.y = yaw;
      shadow.scale.setScalar(Math.max(0.45, 1 - h / 16));
      shadow.material.opacity = Math.max(0.1, 0.88 - h * 0.07);
      shadow.visible = p.y < 14;

      chev.position.set(p.x, p.y + 2.45 + Math.sin(elapsed * 4) * 0.08, p.z);
      chev.rotation.y = elapsed * 1.4;
    };

    updateCarShadow(this.blueShadow, blueCar, this.blueChevron);
    updateCarShadow(this.orangeShadow, orangeCar, this.orangeChevron);
  }

  dispose() {
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    this._shadowTex.dispose();
    this.group.removeFromParent();
    this.group.clear();
  }
}
