import * as THREE from 'three';

/**
 * Interactive 3D Raycast Spray-Paint & Stencil Studio:
 * - Left-click & drag directly on the 3D car body to paint onto Layer 3 canvas live
 * - 3D surface cursor ring projected onto the mesh normal under pointer
 * - Tools: Airbrush Spray, Solid Marker, Splatter, Stencil Stamp, Eraser
 * - Mirror Symmetry (L <-> R) reflecting hit point & normal across X=0 and raycasting opposite side
 * - 20-step Undo/Redo snapshot stack (Ctrl+Z / Ctrl+Y)
 */

export const SPRAY_TOOLS = Object.freeze([
  Object.freeze({ id: 'airbrush', label: 'Airbrush' }),
  Object.freeze({ id: 'marker', label: 'Marker' }),
  Object.freeze({ id: 'splatter', label: 'Splatter' }),
  Object.freeze({ id: 'stencil', label: 'Stencil' }),
  Object.freeze({ id: 'eraser', label: 'Eraser' }),
]);

export const STENCIL_ICONS = Object.freeze([
  'star', 'lightning', 'skull', 'flame', 'crosshair', 'crown', 'biohazard', 'wings', '07', '99',
]);

export class SprayPaintTool {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;
    this.enabled = false;
    this.carRig = null;

    this.tool = 'airbrush';
    this.color = '#ff4a6e';
    this.size = 38;
    this.flow = 0.72;
    this.mirror = true;
    this.stencil = 'star';
    this.stencilAngle = 0;

    this._raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._painting = false;
    this._undoStack = [];
    this._redoStack = [];
    this._maxUndo = 20;
    this._lastUv = null;
    this._onDirty = null;

    // Crisp 3D surface cursor ring projected onto the car mesh
    const ringGeo = new THREE.RingGeometry(0.84, 1.0, 32);
    this.cursorRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthTest: false,
      }),
    );
    this.cursorRing.visible = false;
    this.cursorRing.renderOrder = 50;

    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    this._onKeyDown = this._onKeyDown.bind(this);
  }

  attach(onDirty) {
    this._onDirty = onDirty;
    this.domElement.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('keydown', this._onKeyDown);
  }

  setCarRig(rig) {
    this.carRig = rig;
    this._undoStack = [];
    this._redoStack = [];
    this._lastUv = null;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled) {
      this._painting = false;
      this.cursorRing.visible = false;
    }
  }

  pushUndoSnapshot() {
    const engine = this.carRig?.paintEngine;
    if (!engine) return;
    const snap = engine.sprayCtx.getImageData(0, 0, engine.size, engine.size);
    this._undoStack.push(snap);
    if (this._undoStack.length > this._maxUndo) this._undoStack.shift();
    this._redoStack = [];
  }

  undo() {
    const engine = this.carRig?.paintEngine;
    if (!engine || this._undoStack.length === 0) return;
    const curr = engine.sprayCtx.getImageData(0, 0, engine.size, engine.size);
    this._redoStack.push(curr);
    const prev = this._undoStack.pop();
    engine.sprayCtx.putImageData(prev, 0, 0);
    engine.composite();
    this._onDirty?.();
  }

  redo() {
    const engine = this.carRig?.paintEngine;
    if (!engine || this._redoStack.length === 0) return;
    const curr = engine.sprayCtx.getImageData(0, 0, engine.size, engine.size);
    this._undoStack.push(curr);
    const next = this._redoStack.pop();
    engine.sprayCtx.putImageData(next, 0, 0);
    engine.composite();
    this._onDirty?.();
  }

  clearLayer() {
    if (!this.carRig?.paintEngine) return;
    this.pushUndoSnapshot();
    this.carRig.paintEngine.clearSpray();
    this._onDirty?.();
  }

  _updateNDC(event) {
    const rect = this.domElement.getBoundingClientRect();
    this._ndc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this._ndc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  _raycastCar() {
    if (!this.carRig?.paintableMeshes?.length) return null;
    this._raycaster.setFromCamera(this._ndc, this.camera);
    const hits = this._raycaster.intersectObjects(this.carRig.paintableMeshes, false);
    return hits[0] ?? null;
  }

  _updateCursor(hit) {
    if (!hit || !this.enabled) {
      this.cursorRing.visible = false;
      return;
    }
    this.cursorRing.visible = true;
    const worldN = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
    this.cursorRing.position.copy(hit.point).addScaledVector(worldN, 0.025);
    this.cursorRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), worldN);
    this.cursorRing.scale.setScalar(Math.max(0.06, this.size * 0.0042));
    this.cursorRing.material.color.set(this.tool === 'eraser' ? '#ffffff' : this.color);
  }

  _paintAtHit(hit) {
    const engine = this.carRig?.paintEngine;
    if (!engine || !hit?.uv) return;

    this._stampUv(engine, hit.uv, false);

    // Mirror symmetry across car local X = 0!
    if (this.mirror && this.carRig.root) {
      const localPt = this.carRig.root.worldToLocal(hit.point.clone());
      const localN = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      const invQ = this.carRig.root.getWorldQuaternion(new THREE.Quaternion()).invert();
      localN.applyQuaternion(invQ);
      if (Math.abs(localPt.x) > 0.06) {
        const mirPt = new THREE.Vector3(-localPt.x, localPt.y, localPt.z);
        const mirN = new THREE.Vector3(-localN.x, localN.y, localN.z).normalize();
        const worldOrigin = this.carRig.root.localToWorld(mirPt.clone().addScaledVector(mirN, 0.6));
        const worldDir = mirN.clone().negate().applyQuaternion(this.carRig.root.getWorldQuaternion(new THREE.Quaternion())).normalize();
        this._raycaster.set(worldOrigin, worldDir);
        const mirHits = this._raycaster.intersectObjects(this.carRig.paintableMeshes, false);
        if (mirHits[0]?.uv) this._stampUv(engine, mirHits[0].uv, true);
      }
    }

    engine.composite();
    this._onDirty?.();
  }

  _stampUv(engine, uv, isMirror) {
    const S = engine.size;
    const x = uv.x * S;
    const y = (1 - uv.y) * S; // CanvasTexture flipY = true
    const g = engine.sprayCtx;
    const r = this.size;

    g.save();
    if (this.tool === 'eraser') {
      g.globalCompositeOperation = 'destination-out';
      g.fillStyle = `rgba(0,0,0,${this.flow})`;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    } else if (this.tool === 'airbrush') {
      const grad = g.createRadialGradient(x, y, r * 0.05, x, y, r);
      grad.addColorStop(0, this.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = this.flow * 0.45;
      g.fillStyle = grad;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      // Fine realistic mist scatter dots
      g.fillStyle = this.color;
      g.globalAlpha = this.flow * 0.5;
      for (let i = 0; i < 14; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = Math.random() * r * 1.1;
        g.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d, 2, 2);
      }
    } else if (this.tool === 'marker') {
      g.globalAlpha = this.flow;
      g.fillStyle = this.color;
      g.beginPath(); g.arc(x, y, r * 0.65, 0, Math.PI * 2); g.fill();
    } else if (this.tool === 'splatter') {
      g.globalAlpha = this.flow;
      g.fillStyle = this.color;
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = Math.pow(Math.random(), 0.7) * r * 1.4;
        const sr = 2 + Math.random() * (r * 0.24);
        g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, sr, 0, Math.PI * 2); g.fill();
      }
    } else if (this.tool === 'stencil') {
      g.globalAlpha = this.flow;
      g.translate(x, y);
      g.rotate((this.stencilAngle * Math.PI) / 180);
      if (isMirror) g.scale(-1, 1);
      g.fillStyle = this.color;
      g.strokeStyle = this.color;
      this._drawStencil(g, this.stencil, r * 1.4);
    }
    g.restore();
  }

  _drawStencil(g, icon, rad) {
    if (icon === 'star') {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI * 0.5;
        const d = i % 2 === 0 ? rad : rad * 0.42;
        if (i === 0) g.moveTo(Math.cos(a) * d, Math.sin(a) * d);
        else g.lineTo(Math.cos(a) * d, Math.sin(a) * d);
      }
      g.closePath();
      g.fill();
    } else if (icon === 'lightning') {
      g.beginPath();
      g.moveTo(rad * 0.2, -rad);
      g.lineTo(-rad * 0.48, rad * 0.08);
      g.lineTo(rad * 0.05, rad * 0.08);
      g.lineTo(-rad * 0.2, rad);
      g.lineTo(rad * 0.5, -rad * 0.08);
      g.lineTo(-rad * 0.05, -rad * 0.08);
      g.closePath();
      g.fill();
    } else if (icon === 'crosshair') {
      g.lineWidth = Math.max(4, rad * 0.12);
      g.beginPath(); g.arc(0, 0, rad * 0.72, 0, Math.PI * 2); g.stroke();
      g.beginPath();
      g.moveTo(-rad, 0); g.lineTo(-rad * 0.3, 0);
      g.moveTo(rad * 0.3, 0); g.lineTo(rad, 0);
      g.moveTo(0, -rad); g.lineTo(0, -rad * 0.3);
      g.moveTo(0, rad * 0.3); g.lineTo(0, rad);
      g.stroke();
    } else if (icon === 'crown') {
      g.beginPath();
      g.moveTo(-rad * 0.85, rad * 0.45);
      g.lineTo(-rad * 0.7, -rad * 0.45);
      g.lineTo(-rad * 0.25, 0);
      g.lineTo(0, -rad * 0.65);
      g.lineTo(rad * 0.25, 0);
      g.lineTo(rad * 0.7, -rad * 0.45);
      g.lineTo(rad * 0.85, rad * 0.45);
      g.closePath();
      g.fill();
    } else if (icon === 'skull') {
      g.beginPath(); g.arc(0, -rad * 0.1, rad * 0.62, 0, Math.PI * 2); g.fill();
      g.fillRect(-rad * 0.34, rad * 0.22, rad * 0.68, rad * 0.45);
      g.globalCompositeOperation = 'destination-out';
      g.beginPath(); g.arc(-rad * 0.22, -rad * 0.08, rad * 0.16, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(rad * 0.22, -rad * 0.08, rad * 0.16, 0, Math.PI * 2); g.fill();
    } else if (icon === 'flame') {
      g.beginPath();
      g.moveTo(0, -rad);
      g.quadraticCurveTo(rad * 0.9, -rad * 0.1, rad * 0.55, rad * 0.65);
      g.quadraticCurveTo(0, rad * 1.05, -rad * 0.55, rad * 0.65);
      g.quadraticCurveTo(-rad * 0.9, -rad * 0.1, 0, -rad);
      g.fill();
    } else if (icon === 'biohazard') {
      g.lineWidth = Math.max(4, rad * 0.18);
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3 - Math.PI * 0.5;
        g.beginPath(); g.arc(Math.cos(a) * rad * 0.42, Math.sin(a) * rad * 0.42, rad * 0.36, 0, Math.PI * 2); g.stroke();
      }
    } else if (icon === 'wings') {
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(0, rad * 0.2);
        g.lineTo(s * rad * 1.0, -rad * 0.5);
        g.lineTo(s * rad * 0.72, rad * 0.08);
        g.lineTo(s * rad * 0.45, rad * 0.42);
        g.closePath();
        g.fill();
      }
    } else {
      g.font = `900 ${Math.round(rad * 1.35)}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(icon, 0, 0);
    }
  }

  _onPointerDown(event) {
    if (!this.enabled || event.button !== 0 || event.target !== this.domElement) return;
    this._updateNDC(event);
    const hit = this._raycastCar();
    if (!hit) return;
    event.stopPropagation();
    this.pushUndoSnapshot();
    this._painting = true;
    this._paintAtHit(hit);
  }

  _onPointerMove(event) {
    if (!this.enabled) return;
    this._updateNDC(event);
    const hit = this._raycastCar();
    this._updateCursor(hit);
    if (this._painting && hit && this.tool !== 'stencil') {
      this._paintAtHit(hit);
    }
  }

  _onPointerUp() {
    this._painting = false;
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
