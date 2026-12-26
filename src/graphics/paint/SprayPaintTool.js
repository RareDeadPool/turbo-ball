import * as THREE from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';

/**
 * Universal 3D Surface Spray-Paint & Stencil System powered by `three-mesh-bvh` + `DecalGeometry`:
 * - Works on ANY imported .glb car regardless of messy or overlapping UVs
 * - Cached high-res alpha brush & stencil textures generated once in memory
 * - Fast BVH-accelerated raycasting (`raycaster.firstHitOnly = true`)
 * - Polygon-offset decals parented inside `carRig.decalGroup` (move, flip & boost with car)
 * - Mirror Symmetry (L <-> R) reflecting hit point & normal across local X = 0
 * - Eraser tool removes nearest decals under cursor
 * - Undo/Redo (Ctrl+Z / Ctrl+Y) + lightweight JSON descriptor persistence
 * - Alt+Click mesh classification hook for custom .glb paintable overrides
 */

export const SPRAY_TOOLS = Object.freeze([
  Object.freeze({ id: 'airbrush', label: 'Airbrush' }),
  Object.freeze({ id: 'marker', label: 'Stripe / Marker' }),
  Object.freeze({ id: 'splatter', label: 'Splatter' }),
  Object.freeze({ id: 'stencil', label: 'Stencil' }),
  Object.freeze({ id: 'eraser', label: 'Eraser' }),
]);

export const STENCIL_ICONS = Object.freeze([
  'star', 'lightning', 'skull', 'flame', 'crosshair', 'crown', 'biohazard', 'wings', '07', '99',
]);

const MAX_DECALS = 240;
const _alphaCache = new Map();

function makeAlphaTexture(key, drawFn, size = 256) {
  if (_alphaCache.has(key)) return _alphaCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.clearRect(0, 0, size, size);
  g.save();
  g.translate(size * 0.5, size * 0.5);
  drawFn(g, size * 0.44);
  g.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  _alphaCache.set(key, tex);
  return tex;
}

function getBrushAlphaMap(tool, stencil) {
  if (tool === 'airbrush') {
    return makeAlphaTexture('tool:airbrush', (g, r) => {
      const grad = g.createRadialGradient(0, 0, r * 0.06, 0, 0, r);
      grad.addColorStop(0, 'rgba(255,255,255,0.92)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.42)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.72)';
      for (let i = 0; i < 64; i++) {
        const a = ((i * 137.5) * Math.PI) / 180;
        const d = ((i * 37) % 100) / 100 * r * 1.05;
        g.fillRect(Math.cos(a) * d, Math.sin(a) * d, 3, 3);
      }
    });
  }
  if (tool === 'marker') {
    return makeAlphaTexture('tool:marker', (g, r) => {
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(0, 0, r * 0.78, 0, Math.PI * 2); g.fill();
    });
  }
  if (tool === 'splatter') {
    return makeAlphaTexture('tool:splatter', (g, r) => {
      g.fillStyle = '#ffffff';
      g.beginPath(); g.arc(0, 0, r * 0.36, 0, Math.PI * 2); g.fill();
      for (let i = 0; i < 24; i++) {
        const a = ((i * 93.1) * Math.PI) / 180;
        const d = r * (0.28 + ((i * 53) % 72) / 100);
        const sr = r * (0.06 + ((i * 17) % 16) / 100);
        g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, sr, 0, Math.PI * 2); g.fill();
      }
    });
  }
  return makeAlphaTexture(`stencil:${stencil}`, (g, rad) => {
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#ffffff';
    if (stencil === 'star') {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI * 0.5;
        const d = i % 2 === 0 ? rad : rad * 0.42;
        if (i === 0) g.moveTo(Math.cos(a) * d, Math.sin(a) * d);
        else g.lineTo(Math.cos(a) * d, Math.sin(a) * d);
      }
      g.closePath(); g.fill();
    } else if (stencil === 'lightning') {
      g.beginPath();
      g.moveTo(rad * 0.2, -rad);
      g.lineTo(-rad * 0.48, rad * 0.08);
      g.lineTo(rad * 0.05, rad * 0.08);
      g.lineTo(-rad * 0.2, rad);
      g.lineTo(rad * 0.5, -rad * 0.08);
      g.lineTo(-rad * 0.05, -rad * 0.08);
      g.closePath(); g.fill();
    } else if (stencil === 'crosshair') {
      g.lineWidth = Math.max(8, rad * 0.14);
      g.beginPath(); g.arc(0, 0, rad * 0.72, 0, Math.PI * 2); g.stroke();
      g.beginPath();
      g.moveTo(-rad, 0); g.lineTo(-rad * 0.3, 0);
      g.moveTo(rad * 0.3, 0); g.lineTo(rad, 0);
      g.moveTo(0, -rad); g.lineTo(0, -rad * 0.3);
      g.moveTo(0, rad * 0.3); g.lineTo(0, rad);
      g.stroke();
    } else if (stencil === 'crown') {
      g.beginPath();
      g.moveTo(-rad * 0.85, rad * 0.45);
      g.lineTo(-rad * 0.7, -rad * 0.45);
      g.lineTo(-rad * 0.25, 0);
      g.lineTo(0, -rad * 0.65);
      g.lineTo(rad * 0.25, 0);
      g.lineTo(rad * 0.7, -rad * 0.45);
      g.lineTo(rad * 0.85, rad * 0.45);
      g.closePath(); g.fill();
    } else if (stencil === 'skull') {
      g.beginPath(); g.arc(0, -rad * 0.1, rad * 0.62, 0, Math.PI * 2); g.fill();
      g.fillRect(-rad * 0.34, rad * 0.22, rad * 0.68, rad * 0.45);
      g.globalCompositeOperation = 'destination-out';
      g.beginPath(); g.arc(-rad * 0.22, -rad * 0.08, rad * 0.16, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(rad * 0.22, -rad * 0.08, rad * 0.16, 0, Math.PI * 2); g.fill();
    } else if (stencil === 'flame') {
      g.beginPath();
      g.moveTo(0, -rad);
      g.quadraticCurveTo(rad * 0.9, -rad * 0.1, rad * 0.55, rad * 0.65);
      g.quadraticCurveTo(0, rad * 1.05, -rad * 0.55, rad * 0.65);
      g.quadraticCurveTo(-rad * 0.9, -rad * 0.1, 0, -rad);
      g.fill();
    } else if (stencil === 'biohazard') {
      g.lineWidth = Math.max(8, rad * 0.18);
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3 - Math.PI * 0.5;
        g.beginPath(); g.arc(Math.cos(a) * rad * 0.42, Math.sin(a) * rad * 0.42, rad * 0.36, 0, Math.PI * 2); g.stroke();
      }
    } else if (stencil === 'wings') {
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(0, rad * 0.2);
        g.lineTo(s * rad, -rad * 0.5);
        g.lineTo(s * rad * 0.72, rad * 0.08);
        g.lineTo(s * rad * 0.45, rad * 0.42);
        g.closePath(); g.fill();
      }
    } else {
      g.font = `900 ${Math.round(rad * 1.35)}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(stencil, 0, 0);
    }
  });
}

function buildDecalMesh(rig, targetMesh, desc) {
  if (!targetMesh || !targetMesh.geometry || targetMesh.isSkinnedMesh) return null;
  const pos = new THREE.Vector3(...desc.pos);
  const rot = new THREE.Euler(...desc.rot);
  const size = new THREE.Vector3(...desc.size);
  const worldPos = rig.root.localToWorld(pos.clone());
  const worldQ = rig.root.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromEuler(rot));
  const worldRot = new THREE.Euler().setFromQuaternion(worldQ);

  let geo;
  try {
    targetMesh.updateMatrixWorld(true);
    geo = new DecalGeometry(targetMesh, worldPos, worldRot, size);
    if (!geo.attributes.position || geo.attributes.position.count === 0) {
      geo.dispose();
      return null;
    }
    // Transform decal vertices back into carRig.root local space so decals ride with the car!
    const invRoot = rig.root.matrixWorld.clone().invert();
    geo.applyMatrix4(invRoot);
  } catch {
    geo?.dispose?.();
    return null;
  }

  const alphaMap = getBrushAlphaMap(desc.tool, desc.stencil);
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(desc.color),
    alphaMap,
    transparent: true,
    opacity: desc.opacity,
    roughness: desc.tool === 'airbrush' ? 0.55 : 0.35,
    metalness: 0.1,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.decalDesc = desc;
  return mesh;
}

/** Projects saved lightweight JSON decal descriptors straight onto any spawned car rig. */
export function applyDecalsToRig(rig, decalList = []) {
  if (!rig?.decalGroup || !Array.isArray(decalList) || decalList.length === 0) return;
  clearRigDecals(rig);
  rig.root.updateMatrixWorld(true);
  for (const desc of decalList.slice(-MAX_DECALS)) {
    const target =
      rig.paintableMeshes.find((m) => m.name && m.name === desc.meshName) ??
      rig.paintableMeshes.find((m) => !m.isSkinnedMesh) ??
      null;
    if (!target) continue;
    const dm = buildDecalMesh(rig, target, desc);
    if (dm) {
      rig.decalGroup.add(dm);
      rig.ownedMaterials?.push(dm.material);
    }
  }
}

export function clearRigDecals(rig) {
  if (!rig?.decalGroup) return;
  const children = [...rig.decalGroup.children];
  for (const c of children) {
    c.geometry?.dispose?.();
    c.material?.dispose?.();
    rig.decalGroup.remove(c);
  }
}

export class SprayPaintTool {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;
    this.enabled = false;
    this.carRig = null;

    this.tool = 'airbrush';
    this.color = '#00E5FF';
    this.size = 38;
    this.flow = 0.78;
    this.mirror = true;
    this.stencil = 'skull';
    this.stencilAngle = 0;

    this._raycaster = new THREE.Raycaster();
    this._raycaster.firstHitOnly = true;
    this._ndc = new THREE.Vector2();
    this._painting = false;
    this._lastPaintPos = new THREE.Vector3();
    this._strokeGroups = []; // undo stack of decal mesh arrays
    this._redoGroups = [];   // redo stack of decal descriptor arrays
    this._activeGroup = null;
    this._onDirty = null;
    this._onAltClickMesh = null;

    const ringGeo = new THREE.RingGeometry(0.84, 1.0, 32);
    this.cursorRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: '#00E5FF',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
        depthTest: false,
      }),
    );
    this.cursorRing.visible = false;
    this.cursorRing.renderOrder = 50;

    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    this._onKeyDown = this._onKeyDown.bind(this);
    this._activePointers = new Set();
  }

  attach(onDirty, onAltClickMesh = null) {
    this._onDirty = onDirty;
    this._onAltClickMesh = onAltClickMesh;
    this.domElement.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('keydown', this._onKeyDown);
  }

  setCarRig(rig) {
    this.carRig = rig;
    this._strokeGroups = [];
    this._redoGroups = [];
    this._activeGroup = null;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled) {
      this._painting = false;
      this.cursorRing.visible = false;
    }
  }

  exportDecals() {
    if (!this.carRig?.decalGroup) return [];
    return this.carRig.decalGroup.children
      .map((m) => m.userData.decalDesc)
      .filter(Boolean);
  }

  loadDecals(list = []) {
    if (!this.carRig) return;
    applyDecalsToRig(this.carRig, list);
    this._strokeGroups = [];
    this._redoGroups = [];
  }

  clearLayer() {
    if (!this.carRig) return;
    clearRigDecals(this.carRig);
    this._strokeGroups = [];
    this._redoGroups = [];
    this._onDirty?.();
  }

  undo() {
    if (!this.carRig?.decalGroup || this._strokeGroups.length === 0) return;
    const meshes = this._strokeGroups.pop();
    const descs = [];
    for (const m of meshes) {
      if (m.userData.decalDesc) descs.push(m.userData.decalDesc);
      m.geometry?.dispose?.();
      m.material?.dispose?.();
      this.carRig.decalGroup.remove(m);
    }
    this._redoGroups.push(descs);
    this._onDirty?.();
  }

  redo() {
    if (!this.carRig?.decalGroup || this._redoGroups.length === 0) return;
    const descs = this._redoGroups.pop();
    const recreated = [];
    for (const d of descs) {
      const target =
        this.carRig.paintableMeshes.find((m) => m.name && m.name === d.meshName) ??
        this.carRig.paintableMeshes[0];
      if (!target) continue;
      const dm = buildDecalMesh(this.carRig, target, d);
      if (dm) {
        this.carRig.decalGroup.add(dm);
        recreated.push(dm);
      }
    }
    if (recreated.length) this._strokeGroups.push(recreated);
    this._onDirty?.();
  }

  _updateNDC(event) {
    const rect = this.domElement.getBoundingClientRect();
    this._ndc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this._ndc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  _raycast(targets) {
    if (!targets?.length) return null;
    this._raycaster.setFromCamera(this._ndc, this.camera);
    const hits = this._raycaster.intersectObjects(targets, false);
    return hits[0] ?? null;
  }

  _updateCursor(hit) {
    if (!hit || !this.enabled) {
      this.cursorRing.visible = false;
      return;
    }
    this.cursorRing.visible = true;
    const worldN = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
    this.cursorRing.position.copy(hit.point).addScaledVector(worldN, 0.028);
    this.cursorRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), worldN);
    this.cursorRing.scale.setScalar(this._brushRadiusMeters());
    this.cursorRing.material.color.set(this.tool === 'eraser' ? '#ff1e56' : this.color);
  }

  _brushRadiusMeters() {
    return THREE.MathUtils.lerp(0.08, 0.56, (this.size - 8) / 102);
  }

  _stampDescriptor(targetMesh, localPos, localNormal, isMirror = false) {
    const rig = this.carRig;
    if (!rig?.decalGroup || !targetMesh || targetMesh.isSkinnedMesh) return null;

    // Enforce decal cap so GPU memory stays bounded
    while (rig.decalGroup.children.length >= MAX_DECALS) {
      const oldest = rig.decalGroup.children[0];
      oldest.geometry?.dispose?.();
      oldest.material?.dispose?.();
      rig.decalGroup.remove(oldest);
    }

    const r = this._brushRadiusMeters() * (this.tool === 'stencil' ? 1.8 : 1.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), localNormal.clone().normalize());
    const spin = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 0, 1),
      ((isMirror ? -this.stencilAngle : this.stencilAngle) * Math.PI) / 180,
    );
    q.multiply(spin);
    const e = new THREE.Euler().setFromQuaternion(q);

    const desc = {
      pos: [Number(localPos.x.toFixed(3)), Number(localPos.y.toFixed(3)), Number(localPos.z.toFixed(3))],
      rot: [Number(e.x.toFixed(4)), Number(e.y.toFixed(4)), Number(e.z.toFixed(4))],
      size: [Number(r.toFixed(3)), Number(r.toFixed(3)), Number(Math.max(0.28, r * 0.8).toFixed(3))],
      tool: this.tool,
      color: this.color,
      opacity: this.tool === 'airbrush' ? Math.max(0.18, this.flow * 0.58) : this.flow,
      stencil: this.stencil,
      meshName: targetMesh.name || '',
    };
    const dm = buildDecalMesh(rig, targetMesh, desc);
    if (!dm) return null;
    rig.decalGroup.add(dm);
    return dm;
  }

  _paintAtHit(hit) {
    const rig = this.carRig;
    if (!rig) return;

    if (this.tool === 'eraser') {
      const localP = rig.root.worldToLocal(hit.point.clone());
      const thresh = this._brushRadiusMeters() * 1.35;
      const toRemove = rig.decalGroup.children.filter((m) => {
        const dp = m.userData.decalDesc?.pos;
        if (!dp) return false;
        return Math.hypot(dp[0] - localP.x, dp[1] - localP.y, dp[2] - localP.z) < thresh;
      });
      for (const m of toRemove) {
        m.geometry?.dispose?.();
        m.material?.dispose?.();
        rig.decalGroup.remove(m);
      }
      if (toRemove.length) this._onDirty?.();
      return;
    }

    const localPos = rig.root.worldToLocal(hit.point.clone());
    const worldN = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
    const invRootQ = rig.root.getWorldQuaternion(new THREE.Quaternion()).invert();
    const localN = worldN.clone().applyQuaternion(invRootQ).normalize();

    const created = [];
    const primary = this._stampDescriptor(hit.object, localPos, localN, false);
    if (primary) created.push(primary);

    // Mirror symmetry across car local X = 0
    if (this.mirror && Math.abs(localPos.x) > 0.06) {
      const mirPos = new THREE.Vector3(-localPos.x, localPos.y, localPos.z);
      const mirN = new THREE.Vector3(-localN.x, localN.y, localN.z).normalize();
      const rayOrig = rig.root.localToWorld(mirPos.clone().addScaledVector(mirN, 0.55));
      const rayDir = mirN.clone().negate().applyQuaternion(rig.root.getWorldQuaternion(new THREE.Quaternion())).normalize();
      this._raycaster.set(rayOrig, rayDir);
      const mirHits = this._raycaster.intersectObjects(rig.paintableMeshes, false);
      if (mirHits[0]) {
        const mp = rig.root.worldToLocal(mirHits[0].point.clone());
        const mn = mirHits[0].face.normal.clone().transformDirection(mirHits[0].object.matrixWorld).applyQuaternion(invRootQ).normalize();
        const mirDecal = this._stampDescriptor(mirHits[0].object, mp, mn, true);
        if (mirDecal) created.push(mirDecal);
      }
    }

    if (created.length) {
      if (this._activeGroup) this._activeGroup.push(...created);
      else this._strokeGroups.push(created);
      this._redoGroups = [];
      this._onDirty?.();
    }
  }

  _onPointerDown(event) {
    if (!this.enabled || event.target !== this.domElement) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    this._activePointers.add(event.pointerId);
    // 2+ fingers (pinch-zoom / orbit) -> cancel active paint stroke so OrbitControls handles camera!
    if (this._activePointers.size >= 2) {
      if (this._painting) {
        this._painting = false;
        if (this._activeGroup) {
          for (const m of this._activeGroup) {
            m.geometry?.dispose?.();
            m.material?.dispose?.();
            this.carRig?.decalGroup?.remove(m);
          }
          this._strokeGroups.pop();
          this._activeGroup = null;
        }
      }
      this.cursorRing.visible = false;
      return;
    }

    this._updateNDC(event);

    // Alt+Click tags/untags ANY mesh on the car as bodyPaint!
    if (event.altKey && this.carRig?.solidMeshes?.length && this._onAltClickMesh) {
      const hitAny = this._raycast(this.carRig.solidMeshes);
      if (hitAny?.object) {
        event.stopPropagation();
        this._onAltClickMesh(hitAny.object);
      }
      return;
    }

    const hit = this._raycast(this.carRig?.paintableMeshes);
    if (!hit) return;
    event.stopPropagation();
    this._activeGroup = [];
    this._strokeGroups.push(this._activeGroup);
    this._painting = true;
    this._lastPaintPos.copy(hit.point);
    this._paintAtHit(hit);
  }

  _onPointerMove(event) {
    if (!this.enabled) return;
    if (this._activePointers.size >= 2) return;
    this._updateNDC(event);
    const hit = this._raycast(event.altKey ? this.carRig?.solidMeshes : this.carRig?.paintableMeshes);
    this._updateCursor(hit);
    if (this._painting && hit && this.tool !== 'stencil') {
      const spacing = this._brushRadiusMeters() * (this.tool === 'airbrush' ? 0.34 : 0.25);
      if (hit.point.distanceTo(this._lastPaintPos) >= spacing) {
        this._lastPaintPos.copy(hit.point);
        this._paintAtHit(hit);
      }
    }
  }

  _onPointerUp(event) {
    if (event?.pointerId !== undefined) this._activePointers.delete(event.pointerId);
    else this._activePointers.clear();
    this._painting = false;
    if (this._activeGroup && this._activeGroup.length === 0) {
      this._strokeGroups.pop();
    }
    this._activeGroup = null;
  }

  _onKeyDown(event) {
    if (!this.enabled) return;
    if ((event.ctrlKey || event.metaKey) && event.code === 'KeyZ') {
      event.preventDefault();
      if (event.shiftKey) this.redo();
      else this.undo();
    } else if ((event.ctrlKey || event.metaKey) && event.code === 'KeyY') {
      event.preventDefault();
      this.redo();
    }
  }

  dispose() {
    this.domElement.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('keydown', this._onKeyDown);
    this.cursorRing.geometry.dispose();
    this.cursorRing.material.dispose();
    this.cursorRing.removeFromParent();
  }
}
