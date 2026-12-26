import * as THREE from 'three';
import { ARSENAL_CARS, getCarMeta, normalizeCarId, resolveCarRig } from '../graphics/cars/CarRegistry.js';
import { GLBCarLoader } from '../graphics/cars/GLBCarLoader.js';
import { autoRigGLBCar } from '../graphics/cars/CarAutoRigger.js';
import { BOOST_THEMES, RIM_STYLES } from '../graphics/cars/CarPartsLibrary.js';
import { PAINT_FINISHES } from '../graphics/paint/CarPaintEngine.js';
import { SPRAY_TOOLS, STENCIL_ICONS, SprayPaintTool, applyDecalsToRig, clearRigDecals } from '../graphics/paint/SprayPaintTool.js';
import { GarageAnimator } from '../graphics/GarageAnimator.js';

const STITCH_SWATCHES = ['#FFD000', '#00E5FF', '#FF1E56', '#FFFFFF', '#00E676', '#9D4EDD'];

const CAMERA_PRESETS = Object.freeze([
  Object.freeze({ id: 'hero', label: '3/4', pos: [4.7, 1.9, 5.1], target: [0.0, 0.72, 0.0] }),
  Object.freeze({ id: 'top', label: 'HOOD', pos: [0.0, 5.9, 1.8], target: [0.0, 0.65, 0.0] }),
  Object.freeze({ id: 'left', label: 'SIDE', pos: [-5.8, 1.35, 0.2], target: [0.0, 0.68, 0.0] }),
  Object.freeze({ id: 'rear', label: 'REAR', pos: [2.8, 1.65, -5.5], target: [0.0, 0.72, 0.0] }),
]);

const TOOL_SVGS = {
  airbrush: '<svg viewBox="0 0 24 24"><path d="M18 4V3c0-.55-.45-1-1-1H5c-.55 0-1 .45-1 1v4c0 .55.45 1 1 1h12c.55 0 1-.45 1-1V6h1v4H9v11c0 .55.45 1 1 1h2c.55 0 1-.45 1-1v-9h8V4h-3z"/></svg>',
  marker: '<svg viewBox="0 0 24 24"><path d="M7 14c-1.66 0-3 1.34-3 3 0 1.31-1.16 2-2 2 .92 1.22 2.49 2 4 2 2.21 0 4-1.79 4-4 0-1.66-1.34-3-3-3zm13.71-9.37l-1.34-1.34a1 1 0 0 0-1.41 0L9 12.25 11.75 15l8.96-8.96a1 1 0 0 0 0-1.41z"/></svg>',
  splatter: '<svg viewBox="0 0 24 24"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>',
  stencil: '<svg viewBox="0 0 24 24"><path d="M12 2C9.24 2 7 4.24 7 7l3 7H8v3h8v-3h-2l3-7c0-2.76-2.24-5-5-5zM6 19v2h12v-2H6z"/></svg>',
  eraser: '<svg viewBox="0 0 24 24"><path d="M16.24 3.56l4.95 4.94c.78.79.78 2.05 0 2.84L12 20.53a4.01 4.01 0 0 1-5.66 0L2.81 17a2 2 0 0 1 0-2.83l10.6-10.6c.78-.78 2.05-.78 2.83 0zM4.22 15.58l3.54 3.53c.78.79 2.04.79 2.83 0l3.53-3.53-4.95-4.95-4.95 4.95z"/></svg>',
};

const TAB_TITLES = { chassis: 'CHASSIS', paint: 'PAINT & LIVERY', spray: 'SPRAY STUDIO', fx: 'WHEELS & BOOST' };
const STENCIL_LABELS = { skull: 'SKULL', lightning: 'BOLT', flame: 'FLAME', star: 'STAR', crown: 'CROWN', crosshair: 'AIM', biohazard: 'BIO', wings: 'WING', '07': '07', '99': '99' };

/**
 * Stitch Frost League Garage & Universal GLB Spray Studio:
 * - Loads real .glb cars from /models/cars/*.glb (graceful procedural fallback)
 * - GSAP-powered camera transitions & bounce drop-in car swap animations
 * - Universal three-mesh-bvh + DecalGeometry 3D spray-painting & JSON persistence
 * - Drag-and-drop custom .glb testing + F4 Dev Calibration drawer (Copy JSON config!)
 * - Alt+Click manual mesh paintability tagging
 */
export class ArsenalGarage {
  constructor(rootEl, saveManager, cameraController, rendererDomEl, callbacks = {}) {
    this.root = rootEl;
    this.save = saveManager;
    this.cameraCtrl = cameraController;
    this.domEl = rendererDomEl;
    this.cb = { onExit: callbacks.onExit ?? (() => {}) };

    this.active = false;
    this.activeTab = 'spray';
    this.carId = normalizeCarId(saveManager.selectedCarId);
    this.loadout = saveManager.getCarLoadout(this.carId);
    this.rig = null;
    this.spinEnabled = true;
    this.testBoost = false;
    this._baseY = 0.722;
    this._loadSeq = 0;
    this._decalSaveTimer = null;
    this._toastTimer = null;
    this._activeCamPreset = 'hero';
    this._customGLB = null; // { file, calibration }
    this._calOverrides = {}; // carId -> calibration patch

    this.animator = new GarageAnimator();
    this._onOrbitStart = () => {
      this.animator.stopCamera();
      this._activeCamPreset = '';
      this._syncCamButtons();
    };
    this._onKeyDown = (e) => {
      if (!this.active) return;
      if (e.code === 'F4') {
        e.preventDefault();
        this.calDrawer?.classList.toggle('is-open');
        this._syncCalibrationUI();
      }
    };
    this._onDragOver = (e) => {
      if (!this.active) return;
      e.preventDefault();
      this.dropOverlay?.classList.add('is-active');
    };
    this._onDragLeave = (e) => {
      if (!this.active || e.target !== this.dropOverlay) return;
      this.dropOverlay?.classList.remove('is-active');
    };
    this._onDrop = async (e) => {
      if (!this.active) return;
      e.preventDefault();
      this.dropOverlay?.classList.remove('is-active');
      const file = [...(e.dataTransfer?.files ?? [])].find((f) => /\.(glb|gltf)$/i.test(f.name));
      if (!file) return;
      await this._loadDroppedGLB(file);
    };

    this.sprayTool = new SprayPaintTool(cameraController.getCamera(), rendererDomEl);
    this._buildShowroom();
    this._buildUI();
    this.sprayTool.attach(
      () => this._scheduleDecalPersist(),
      (mesh) => this._handleAltClickMesh(mesh),
    );
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('dragover', this._onDragOver);
    window.addEventListener('dragleave', this._onDragLeave);
    window.addEventListener('drop', this._onDrop);
  }

  getCustomGLB() {
    return this._customGLB;
  }

  getCalibrationOverride(carId) {
    return this._calOverrides[carId] ?? null;
  }

  _buildShowroom() {
    this.group = new THREE.Group();
    this.group.name = 'arsenal-garage-showroom';
    this.group.visible = false;

    const domeCanvas = document.createElement('canvas');
    domeCanvas.width = 512; domeCanvas.height = 256;
    const dg = domeCanvas.getContext('2d');
    const bg = dg.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0.0, '#070a0f');
    bg.addColorStop(0.45, '#111824');
    bg.addColorStop(0.56, '#1a2736');
    bg.addColorStop(0.68, '#090c12');
    bg.addColorStop(1.0, '#05070a');
    dg.fillStyle = bg; dg.fillRect(0, 0, 512, 256);
    dg.fillStyle = 'rgba(205,240,255,0.48)';
    dg.fillRect(60, 42, 130, 7); dg.fillRect(310, 42, 140, 7);
    dg.fillStyle = 'rgba(255,208,0,0.22)';
    dg.fillRect(195, 118, 120, 5);
    this._domeTex = new THREE.CanvasTexture(domeCanvas);
    this._domeTex.colorSpace = THREE.SRGBColorSpace;

    this.group.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(42, 32, 20),
        new THREE.MeshBasicMaterial({ map: this._domeTex, side: THREE.BackSide, fog: false }),
      ),
    );

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(30, 64),
      new THREE.MeshStandardMaterial({ color: '#0c1118', roughness: 0.48, metalness: 0.4 }),
    );
    floor.rotation.x = -Math.PI * 0.5; floor.position.y = -0.34; floor.receiveShadow = true;
    this.group.add(floor);

    this.turntable = new THREE.Group();
    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(4.05, 4.45, 0.34, 64),
      new THREE.MeshStandardMaterial({ color: '#18202c', roughness: 0.28, metalness: 0.78 }),
    );
    deck.position.y = -0.17; deck.receiveShadow = true;
    const trim = new THREE.Mesh(
      new THREE.TorusGeometry(3.45, 0.025, 8, 96),
      new THREE.MeshStandardMaterial({ color: '#3b4d63', roughness: 0.28, metalness: 0.88 }),
    );
    trim.rotation.x = Math.PI * 0.5; trim.position.y = 0.005;
    this.turntable.add(deck, trim);

    this._ledRingMat = new THREE.MeshStandardMaterial({
      color: '#00e5ff', emissive: '#00e5ff', emissiveIntensity: 2.2, roughness: 0.2, metalness: 0.1,
    });
    const ledRing = new THREE.Mesh(new THREE.TorusGeometry(4.08, 0.042, 12, 96), this._ledRingMat);
    ledRing.rotation.x = Math.PI * 0.5; ledRing.position.y = -0.02;
    this.group.add(ledRing, this.turntable);

    const hemi = new THREE.HemisphereLight('#c8dff8', '#141a24', 0.7);
    this._keyLight = new THREE.SpotLight('#fff6ea', 102, 36, Math.PI * 0.28, 0.45, 1.4);
    this._keyLight.position.set(5.5, 9.5, 6.2);
    this._keyLight.castShadow = true;
    this._keyLight.shadow.mapSize.set(1024, 1024);
    this._keyLight.shadow.bias = -0.0004;
    this._keyLight.target.position.set(0, 0.6, 0);

    const fillL = new THREE.DirectionalLight('#00d5ff', 1.35); fillL.position.set(-9, 4.2, -5.5);
    const rimR = new THREE.DirectionalLight('#ffb04a', 1.05); rimR.position.set(7.5, 3.8, -7.5);
    this.group.add(hemi, this._keyLight, this._keyLight.target, fillL, rimR);
    this.group.add(this.sprayTool.cursorRing);
  }

  _buildUI() {
    this.el = document.createElement('div');
    this.el.className = 'tb-overlay tb-garage-overlay';
    this.el.innerHTML = `
      <header class="gg-header">
        <div class="gg-h-left">
          <button type="button" class="gg-back" id="gg-back-btn" title="Back to Menu"><span class="unskew">«</span></button>
          <h1 class="gg-title">GARAGE <span>//</span> <em id="gg-title-sub" style="font-style:normal">SPRAY STUDIO</em></h1>
          <span class="gg-src-pill" id="gg-src-pill">GLB</span>
        </div>

        <nav class="gg-tabs" aria-label="Garage Tabs">
          <button type="button" class="gg-tab" data-tab="chassis"><span class="unskew">CHASSIS</span></button>
          <button type="button" class="gg-tab" data-tab="paint"><span class="unskew">PAINT &amp; LIVERY</span></button>
          <button type="button" class="gg-tab is-active" data-tab="spray"><span class="unskew">SPRAY STUDIO</span></button>
          <button type="button" class="gg-tab" data-tab="fx"><span class="unskew">WHEELS &amp; BOOST</span></button>
        </nav>

        <div class="gg-h-right">
          <button type="button" class="gg-panel-toggle" id="gg-panel-toggle">PANEL</button>
          <button type="button" class="vl-icon-btn" id="gg-undo" title="Undo (Ctrl+Z)"><svg viewBox="0 0 24 24"><path d="M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z"/></svg></button>
          <button type="button" class="vl-icon-btn" id="gg-redo" title="Redo (Ctrl+Y)"><svg viewBox="0 0 24 24"><path d="M18.4 10.6C16.55 9 14.15 8 11.5 8c-4.65 0-8.58 3.03-9.96 7.22L3.9 16c1.05-3.19 4.05-5.5 7.6-5.5 1.95 0 3.73.72 5.12 1.88L13 16h9V7l-3.6 3.6z"/></svg></button>
          <button type="button" class="gg-mirror" id="gg-mirror-btn"><span id="gg-mirror-label">MIRROR L ↔ R : ON</span></button>
          <button type="button" class="gg-equip" id="gg-equip-btn"><span>EQUIP CAR</span></button>
        </div>
      </header>

      <main class="gg-workspace">
        <aside class="gg-tool-strip" id="gg-tool-strip" aria-label="Spray Tools"></aside>

        <aside class="gg-inspector" aria-label="Customization Panel">
          <section class="gg-tab-pane" data-pane="chassis">
            <div>
              <div class="gg-detail-name" id="gg-detail-name">TERMINATOR</div>
              <div class="gg-detail-sub" id="gg-detail-sub">DM-01 • ARMORED MUSCLE</div>
              <div class="gg-detail-tag" id="gg-detail-tag"></div>
            </div>
            <div id="gg-stats" style="display:flex;flex-direction:column;gap:6px"></div>
            <div style="border-top:1px solid var(--outline);padding-top:10px">
              <div class="gg-field-head"><span>PRESETS</span><b>SAVE / LOAD</b></div>
              <div class="gg-preset-row" id="gg-presets"></div>
            </div>
            <div class="gg-btn-row-2" style="border-top:1px solid var(--outline);padding-top:10px">
              <button type="button" class="gg-small-btn" id="gg-randomize">RANDOMIZE</button>
              <button type="button" class="gg-small-btn is-danger" id="gg-reset-car">RESET CAR</button>
            </div>
          </section>

          <section class="gg-tab-pane" data-pane="paint">
            <div>
              <div class="gg-field-head"><span>PRIMARY PAINT</span><b id="gg-paint-count">0 MESH</b></div>
              <input type="color" id="gg-primary-col" class="gg-color-pick" value="#146ee0" />
              <div class="gg-swatch-6" id="gg-primary-sw"></div>
            </div>
            <div>
              <div class="gg-field-head"><span>PAINT FINISH</span></div>
              <select id="gg-finish" class="gg-select"></select>
            </div>
            <button type="button" class="gg-small-btn" id="gg-reset-factory">RESET FACTORY PAINT</button>
            <div class="gg-hint-tiny">Hold <b>Alt + Click</b> any panel in Spray Studio to tag/untag it as paintable.</div>
          </section>

          <section class="gg-tab-pane is-open" data-pane="spray">
            <div>
              <div class="gg-field-head"><span>PIGMENT</span><b id="gg-pigment-fin">SATIN</b></div>
              <input type="color" id="gg-spray-col" class="gg-color-pick" value="#00E5FF" />
              <div class="gg-swatch-6" id="gg-spray-sw"></div>
            </div>
            <div style="border-top:1px solid var(--outline);padding-top:8px;display:flex;flex-direction:column;gap:8px">
              <div>
                <div class="gg-field-head"><span>SIZE</span><b id="gg-br-sz-val">38%</b></div>
                <input type="range" id="gg-br-sz" min="8" max="110" step="1" class="gg-hud-range" value="38" />
              </div>
              <div>
                <div class="gg-field-head"><span>FLOW</span><b id="gg-br-fl-val">78%</b></div>
                <input type="range" id="gg-br-fl" min="10" max="100" step="1" class="gg-hud-range is-cyan" value="78" />
              </div>
            </div>
            <div style="border-top:1px solid var(--outline);padding-top:8px" id="gg-stencil-field">
              <div class="gg-field-head"><span>STENCILS</span><b id="gg-st-ang-val">0°</b></div>
              <div class="gg-stencil-grid" id="gg-stencils"></div>
              <input type="range" id="gg-st-ang" min="-180" max="180" step="5" value="0" class="gg-hud-range is-cyan" style="margin-top:8px" />
            </div>
            <div class="gg-btn-row-2" style="border-top:1px solid var(--outline);padding-top:8px">
              <button type="button" class="gg-small-btn is-danger" id="gg-clear-spray">CLEAR</button>
              <button type="button" class="gg-small-btn" id="gg-spin-btn">SPIN: OFF</button>
            </div>
            <div class="gg-hint-tiny">LMB: Spray · RMB: Orbit · Alt+Click: Tag Mesh · F4: Calibrate · Drop .GLB anywhere</div>
          </section>

          <section class="gg-tab-pane" data-pane="fx">
            <div>
              <div class="gg-field-head"><span>RIM STYLE (FALLBACK)</span></div>
              <div class="gg-chip-2" id="gg-rim-styles"></div>
            </div>
            <div>
              <div class="gg-field-head"><span>RIM COLOR</span></div>
              <input type="color" id="gg-rim-col" class="gg-color-pick" />
              <div class="gg-swatch-6" id="gg-rim-sw"></div>
            </div>
            <div>
              <div class="gg-field-head"><span>CALIPER COLOR</span></div>
              <input type="color" id="gg-cal-col" class="gg-color-pick" />
              <div class="gg-swatch-6" id="gg-cal-sw"></div>
            </div>
            <div>
              <div class="gg-field-head"><span>LIGHTS / ACCENT</span></div>
              <input type="color" id="gg-acc-col" class="gg-color-pick" />
              <div class="gg-swatch-6" id="gg-acc-sw"></div>
            </div>
            <div>
              <div class="gg-field-head"><span>BOOST THEME</span></div>
              <div class="gg-chip-2" id="gg-boost-themes"></div>
            </div>
            <div>
              <div class="gg-field-head"><span>CUSTOM BOOST</span></div>
              <div style="display:grid;grid-template-columns:1fr auto;gap:5px">
                <input type="color" id="gg-boost-custom" class="gg-color-pick" value="#00E5FF" />
                <button type="button" class="gg-small-btn" id="gg-boost-clear">THEME</button>
              </div>
            </div>
          </section>
        </aside>
      </main>

      <footer class="gg-footer">
        <div class="gg-foot-left">
          <button type="button" class="gg-boost-btn" id="gg-boost-test"><span class="unskew">TEST BOOST</span></button>
          <div class="gg-cam-tabs" id="gg-cam-bar"></div>
          <button type="button" class="gg-cam-btn" id="gg-cal-toggle" title="Dev Calibration (F4)"><span class="unskew">F4 CAL</span></button>
        </div>
        <div class="gg-car-dock" id="gg-car-dock"></div>
      </footer>

      <div class="gg-cal-drawer" id="gg-cal-drawer">
        <div class="gg-cal-head">
          <span>DEV CALIBRATION (F4)</span>
          <button type="button" class="gg-small-btn" id="gg-cal-close">✕</button>
        </div>
        <div>
          <div class="gg-field-head"><span>ROTATION Y</span><b id="gg-cal-rot-val">0°</b></div>
          <div class="gg-rot-row">
            <button type="button" class="gg-small-btn" data-cal-rot="0">0°</button>
            <button type="button" class="gg-small-btn" data-cal-rot="90">90°</button>
            <button type="button" class="gg-small-btn" data-cal-rot="180">180°</button>
            <button type="button" class="gg-small-btn" data-cal-rot="270">270°</button>
          </div>
        </div>
        <div>
          <div class="gg-field-head"><span>SCALE</span><b id="gg-cal-sc-val">1.00×</b></div>
          <input type="range" id="gg-cal-sc" min="0.6" max="1.6" step="0.02" value="1" class="gg-hud-range" />
        </div>
        <div>
          <div class="gg-field-head"><span>Y / WHEEL OFFSET</span><b id="gg-cal-y-val">0.00</b></div>
          <input type="range" id="gg-cal-y" min="-0.35" max="0.35" step="0.01" value="0" class="gg-hud-range is-cyan" />
        </div>
        <div>
          <div class="gg-field-head"><span>THRUSTER Z SHIFT</span><b id="gg-cal-tz-val">0.00</b></div>
          <input type="range" id="gg-cal-tz" min="-0.6" max="0.6" step="0.02" value="0" class="gg-hud-range" />
        </div>
        <div class="gg-hint-tiny" id="gg-cal-info">Wheels: 0 · Paintable: 0</div>
        <button type="button" class="tb-cta" id="gg-copy-json" style="padding:8px;font-size:14px">COPY CAR CONFIG JSON</button>
      </div>

      <div class="gg-drop-overlay" id="gg-drop-overlay">
        <h2>DROP .GLB MODEL</h2>
        <p>Auto-rigs wheels, materials, BVH decals &amp; twin thrusters instantly</p>
      </div>
      <div class="gg-toast" id="gg-toast"></div>
    `;

    this.dropOverlay = this.el.querySelector('#gg-drop-overlay');
    this.calDrawer = this.el.querySelector('#gg-cal-drawer');
    this._toastEl = this.el.querySelector('#gg-toast');
    this.el.querySelector('#gg-panel-toggle')?.addEventListener('click', () => {
      this.el.querySelector('.gg-inspector')?.classList.toggle('is-collapsed');
    });
    this._populateControls();
    this._wireEvents();
    this.root.appendChild(this.el);
  }

  _populateControls() {
    const dock = this.el.querySelector('#gg-car-dock');
    for (const meta of ARSENAL_CARS) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'gg-car-chip'; b.dataset.carId = meta.id;
      b.innerHTML = `<span class="unskew">${meta.name}</span>`;
      b.addEventListener('click', () => this.selectCar(meta.id));
      dock.appendChild(b);
    }

    const toolStrip = this.el.querySelector('#gg-tool-strip');
    for (const t of SPRAY_TOOLS) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'gg-tool-btn'; b.dataset.tool = t.id; b.title = t.label;
      b.innerHTML = TOOL_SVGS[t.id] ?? '';
      b.addEventListener('click', () => { this.sprayTool.tool = t.id; this._syncSprayUI(); });
      toolStrip.appendChild(b);
    }

    const finSel = this.el.querySelector('#gg-finish');
    for (const f of PAINT_FINISHES) {
      const opt = document.createElement('option'); opt.value = f.id; opt.textContent = f.label;
      finSel.appendChild(opt);
    }

    const stWrap = this.el.querySelector('#gg-stencils');
    for (const s of STENCIL_ICONS) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'gg-stencil-btn'; b.dataset.stencil = s;
      b.textContent = STENCIL_LABELS[s] ?? s.toUpperCase();
      b.addEventListener('click', () => { this.sprayTool.stencil = s; this.sprayTool.tool = 'stencil'; this._syncSprayUI(); });
      stWrap.appendChild(b);
    }

    const rimWrap = this.el.querySelector('#gg-rim-styles');
    for (const r of RIM_STYLES) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'gg-chip-btn'; b.dataset.rim = r.id;
      b.textContent = r.label.split(' ')[0].toUpperCase();
      b.addEventListener('click', () => { this._patchLoadout({ rimStyle: r.id }); this.rig?.setRimStyle?.(r.id); this._syncFXUI(); });
      rimWrap.appendChild(b);
    }

    const btWrap = this.el.querySelector('#gg-boost-themes');
    for (const bt of BOOST_THEMES) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'gg-chip-btn'; b.dataset.boost = bt.id;
      b.innerHTML = `<span class="gg-dot" style="background:linear-gradient(135deg,${bt.inner},${bt.outer})"></span>${bt.label.split(' ')[0].toUpperCase()}`;
      b.addEventListener('click', () => { this._patchLoadout({ boostThemeId: bt.id, customBoostColor: '' }); this.rig?.setFlameTheme?.(bt); this._syncFXUI(); });
      btWrap.appendChild(b);
    }

    const bindSwatches = (selector, onPick) => {
      const wrap = this.el.querySelector(selector);
      for (const hex of STITCH_SWATCHES) {
        const sw = document.createElement('button');
        sw.type = 'button'; sw.className = 'gg-sw'; sw.style.background = hex; sw.title = hex;
        sw.addEventListener('click', () => onPick(hex));
        wrap.appendChild(sw);
      }
    };
    bindSwatches('#gg-primary-sw', (hex) => { this._patchLoadout({ primaryColor: hex }); this.rig?.setPrimaryColor?.(hex); this.el.querySelector('#gg-primary-col').value = hex; });
    bindSwatches('#gg-spray-sw', (hex) => { this.sprayTool.color = hex; this.el.querySelector('#gg-spray-col').value = hex; });
    bindSwatches('#gg-rim-sw', (hex) => { this._patchLoadout({ rimColor: hex }); this.rig?.setRimColor?.(hex); this.el.querySelector('#gg-rim-col').value = hex; });
    bindSwatches('#gg-cal-sw', (hex) => { this._patchLoadout({ caliperColor: hex }); this.rig?.setCaliperColor?.(hex); this.el.querySelector('#gg-cal-col').value = hex; });
    bindSwatches('#gg-acc-sw', (hex) => { this._patchLoadout({ accentColor: hex }); this._applyAccentVisual(hex); this.el.querySelector('#gg-acc-col').value = hex; });

    const camBar = this.el.querySelector('#gg-cam-bar');
    for (const p of CAMERA_PRESETS) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'gg-cam-btn'; b.dataset.cam = p.id;
      b.innerHTML = `<span class="unskew">${p.label}</span>`;
      b.addEventListener('click', () => this.setCameraPreset(p.id));
      camBar.appendChild(b);
    }

    const presetWrap = this.el.querySelector('#gg-presets');
    for (let i = 0; i < 3; i++) {
      const row = document.createElement('div'); row.className = 'gg-preset-slot';
      const loadBtn = document.createElement('button'); loadBtn.type = 'button'; loadBtn.className = 'gg-small-btn gg-preset-load'; loadBtn.dataset.slot = String(i);
      loadBtn.addEventListener('click', () => this._loadPreset(i));
      const saveBtn = document.createElement('button'); saveBtn.type = 'button'; saveBtn.className = 'gg-small-btn'; saveBtn.style.color = 'var(--primary)'; saveBtn.textContent = 'SAVE';
      saveBtn.addEventListener('click', () => this._savePreset(i));
      row.append(loadBtn, saveBtn);
      presetWrap.appendChild(row);
    }
  }

  _wireEvents() {
    for (const tab of this.el.querySelectorAll('.gg-tab')) {
      tab.addEventListener('click', () => this.setTab(tab.dataset.tab));
    }
    const exit = () => { this._flushDecalPersist(); this.cb.onExit(); };
    this.el.querySelector('#gg-back-btn').addEventListener('click', exit);
    this.el.querySelector('#gg-equip-btn').addEventListener('click', exit);
    this.el.querySelector('#gg-undo').addEventListener('click', () => this.sprayTool.undo());
    this.el.querySelector('#gg-redo').addEventListener('click', () => this.sprayTool.redo());
    this.el.querySelector('#gg-mirror-btn').addEventListener('click', () => { this.sprayTool.mirror = !this.sprayTool.mirror; this._syncSprayUI(); });

    this.el.querySelector('#gg-primary-col').addEventListener('input', (e) => {
      this._patchLoadout({ primaryColor: e.target.value });
      this.rig?.setPrimaryColor?.(e.target.value);
    });
    this.el.querySelector('#gg-finish').addEventListener('change', (e) => {
      this._patchLoadout({ finish: e.target.value });
      this.rig?.setFinish?.(e.target.value);
      this.el.querySelector('#gg-pigment-fin').textContent = e.target.value.toUpperCase();
    });
    this.el.querySelector('#gg-reset-factory').addEventListener('click', () => {
      this._patchLoadout({ primaryColor: '' });
      this._rebuildShowroomCar(false);
    });

    this.el.querySelector('#gg-spray-col').addEventListener('input', (e) => { this.sprayTool.color = e.target.value; });
    this.el.querySelector('#gg-br-sz').addEventListener('input', (e) => {
      this.sprayTool.size = Number(e.target.value);
      this.el.querySelector('#gg-br-sz-val').textContent = `${e.target.value}%`;
    });
    this.el.querySelector('#gg-br-fl').addEventListener('input', (e) => {
      this.sprayTool.flow = Number(e.target.value) / 100;
      this.el.querySelector('#gg-br-fl-val').textContent = `${e.target.value}%`;
    });
    this.el.querySelector('#gg-st-ang').addEventListener('input', (e) => {
      this.sprayTool.stencilAngle = Number(e.target.value);
      this.el.querySelector('#gg-st-ang-val').textContent = `${e.target.value}°`;
    });
    this.el.querySelector('#gg-clear-spray').addEventListener('click', () => this.sprayTool.clearLayer());
    this.el.querySelector('#gg-spin-btn').addEventListener('click', () => { this.spinEnabled = !this.spinEnabled; this._syncStageButtons(); });

    this.el.querySelector('#gg-rim-col').addEventListener('input', (e) => { this._patchLoadout({ rimColor: e.target.value }); this.rig?.setRimColor?.(e.target.value); });
    this.el.querySelector('#gg-cal-col').addEventListener('input', (e) => { this._patchLoadout({ caliperColor: e.target.value }); this.rig?.setCaliperColor?.(e.target.value); });
    this.el.querySelector('#gg-acc-col').addEventListener('input', (e) => { this._patchLoadout({ accentColor: e.target.value }); this._applyAccentVisual(e.target.value); });
    this.el.querySelector('#gg-boost-custom').addEventListener('input', (e) => {
      this._patchLoadout({ customBoostColor: e.target.value });
      this.rig?.setFlameTheme?.({ inner: '#fff8ea', outer: e.target.value });
      this._syncFXUI();
    });
    this.el.querySelector('#gg-boost-clear').addEventListener('click', () => {
      this._patchLoadout({ customBoostColor: '' });
      const theme = BOOST_THEMES.find((t) => t.id === this.loadout.boostThemeId) ?? BOOST_THEMES[0];
      this.rig?.setFlameTheme?.(theme);
      this._syncFXUI();
    });

    this.el.querySelector('#gg-boost-test').addEventListener('click', () => { this.testBoost = !this.testBoost; this._syncStageButtons(); });
    this.el.querySelector('#gg-randomize').addEventListener('click', () => this.randomize());
    this.el.querySelector('#gg-reset-car').addEventListener('click', () => this.resetCurrentCar());

    // F4 Dev Calibration drawer controls
    this.el.querySelector('#gg-cal-toggle').addEventListener('click', () => { this.calDrawer.classList.toggle('is-open'); this._syncCalibrationUI(); });
    this.el.querySelector('#gg-cal-close').addEventListener('click', () => this.calDrawer.classList.remove('is-open'));
    for (const b of this.el.querySelectorAll('[data-cal-rot]')) {
      b.addEventListener('click', () => this._applyCalPatch({ rotationY: (Number(b.dataset.calRot) * Math.PI) / 180 }));
    }
    this.el.querySelector('#gg-cal-sc').addEventListener('input', (e) => this._applyCalPatch({ scaleMultiplier: Number(e.target.value) }));
    this.el.querySelector('#gg-cal-y').addEventListener('input', (e) => this._applyCalPatch({ yOffset: Number(e.target.value), wheelOffset: Number(e.target.value) }));
    this.el.querySelector('#gg-cal-tz').addEventListener('input', (e) => {
      const dz = Number(e.target.value);
      this.el.querySelector('#gg-cal-tz-val').textContent = dz.toFixed(2);
      if (this.rig?.flames?.[0]) this.rig.flames[0].position.z = dz;
    });
    this.el.querySelector('#gg-copy-json').addEventListener('click', async () => {
      const json = JSON.stringify(this.rig?.getCalibrationJSON?.() ?? {}, null, 2);
      try { await navigator.clipboard.writeText(json); this._showToast('COPIED CAR CONFIG JSON'); }
      catch { console.log('[CarConfig JSON]', json); this._showToast('LOGGED JSON TO CONSOLE'); }
    });
  }

  _applyCalPatch(patch) {
    if (!this.rig?.applyCalibration) return;
    const prev = this._calOverrides[this.carId] ?? {};
    const next = { ...prev, ...patch };
    this._calOverrides[this.carId] = next;
    if (this._customGLB && this.carId === '__custom__') this._customGLB.calibration = next;
    this.rig.applyCalibration(next);
    this._baseY = -new THREE.Box3().setFromObject(this.rig.root).min.y;
    this.rig.root.position.y = this._baseY;
    this._syncCalibrationUI();
  }

  _handleAltClickMesh(mesh) {
    if (!this.rig?.togglePaintableMesh) return;
    const added = this.rig.togglePaintableMesh(mesh);
    this._showToast(added ? `PAINTABLE: ${mesh.name || 'mesh'}` : `EXCLUDED: ${mesh.name || 'mesh'}`);
    this._syncCalibrationUI();
    const countEl = this.el.querySelector('#gg-paint-count');
    if (countEl) countEl.textContent = `${this.rig.paintableMeshes.length} MESH`;
  }

  async _loadDroppedGLB(file) {
    try {
      this._showToast(`LOADING ${file.name}...`);
      const loaded = await GLBCarLoader.loadFromFile(file);
      this._customGLB = { file, calibration: { rotationY: 0, scaleMultiplier: 1.0, yOffset: 0, wheelOffset: 0 } };
      this.carId = '__custom__';
      this.save.setSelectedCarId('__custom__');
      this._disposeShowroomCar();
      const rig = autoRigGLBCar('__custom__', loaded.scene, {
        calibration: this._customGLB.calibration,
        config: this.loadout,
        targetLength: 4.55,
      });
      this._mountShowroomRig(rig, true);
      this.calDrawer.classList.add('is-open');
      this._syncCalibrationUI();
      this._showToast(`LOADED ${file.name} (${rig.wheelAssemblies.length} WHEELS)`);
    } catch (err) {
      console.error('[ArsenalGarage] Drop load failed:', err);
      this._showToast('FAILED TO LOAD GLB');
    }
  }

  _showToast(text) {
    clearTimeout(this._toastTimer);
    this._toastEl.textContent = text;
    this._toastEl.classList.add('is-open');
    this._toastTimer = setTimeout(() => this._toastEl.classList.remove('is-open'), 2400);
  }

  open(initialTab = null) {
    this.active = true;
    this.group.visible = true;
    this.carId = normalizeCarId(this.save.selectedCarId);
    this.loadout = this.save.getCarLoadout(this.carId);
    if (initialTab && TAB_TITLES[initialTab]) this.activeTab = initialTab;

    const oc = this.cameraCtrl.controls;
    if (oc) {
      oc.enabled = true;
      oc.minDistance = 2.6;
      oc.maxDistance = 12.0;
      oc.maxPolarAngle = Math.PI * 0.49;
      oc.addEventListener('start', this._onOrbitStart);
    }

    this.turntable.rotation.y = 0.25;
    this.testBoost = false;
    this.spinEnabled = this.activeTab !== 'spray';
    this._rebuildShowroomCar(false);
    this.setTab(this.activeTab);
    this.setCameraPreset('hero', true);
    this._syncPresetButtons();
    this._syncStageButtons();
  }

  close() {
    if (!this.active) return;
    this._flushDecalPersist();
    this.animator.stopCamera();
    this.active = false;
    this.sprayTool.setEnabled(false);
    this.sprayTool.setCarRig(null);
    this.group.visible = false;
    this.calDrawer?.classList.remove('is-open');
    this.dropOverlay?.classList.remove('is-active');
    this.testBoost = false;

    const oc = this.cameraCtrl.controls;
    if (oc) {
      oc.removeEventListener('start', this._onOrbitStart);
      oc.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
      oc.minDistance = this.cameraCtrl.config.orbit?.minDistance ?? 8;
      oc.maxDistance = this.cameraCtrl.config.orbit?.maxDistance ?? 220;
      oc.maxPolarAngle = this.cameraCtrl.config.orbit?.maxPolarAngle ?? Math.PI / 2.1;
      oc.enabled = false;
    }
    this._disposeShowroomCar();
  }

  setTab(tabId) {
    if (!TAB_TITLES[tabId]) return;
    this.activeTab = tabId;
    this.el.querySelector('#gg-title-sub').textContent = TAB_TITLES[tabId];
    for (const btn of this.el.querySelectorAll('.gg-tab')) btn.classList.toggle('is-active', btn.dataset.tab === tabId);
    for (const pane of this.el.querySelectorAll('.gg-tab-pane')) pane.classList.toggle('is-open', pane.dataset.pane === tabId);
    const inSpray = this.active && tabId === 'spray';
    this.el.querySelector('#gg-tool-strip').classList.toggle('is-hidden', tabId !== 'spray');
    this.sprayTool.setEnabled(inSpray);
    if (inSpray) { this.spinEnabled = false; this._syncStageButtons(); }
    const oc = this.cameraCtrl.controls;
    if (oc) {
      oc.mouseButtons.LEFT = inSpray ? null : THREE.MOUSE.ROTATE;
      oc.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
    }
    this._syncSprayUI();
  }

  setCameraPreset(presetId, instant = false) {
    const p = CAMERA_PRESETS.find((c) => c.id === presetId) ?? CAMERA_PRESETS[0];
    this._activeCamPreset = p.id;
    this._syncCamButtons();
    if (instant) {
      this.animator.stopCamera();
      this.cameraCtrl.setPose({ x: p.pos[0], y: p.pos[1], z: p.pos[2] }, { x: p.target[0], y: p.target[1], z: p.target[2] });
    } else {
      this.animator.animateCamera(this.cameraCtrl.instance, this.cameraCtrl.controls, p.pos, p.target, { duration: 0.75, ease: 'power3.out' });
    }
  }

  selectCar(carId) {
    const norm = normalizeCarId(carId);
    if (norm === this.carId && this.rig) return;
    this._flushDecalPersist();
    this.carId = norm;
    this.save.setSelectedCarId(norm);
    this.loadout = this.save.getCarLoadout(norm);
    this._rebuildShowroomCar(true);
  }

  randomize() {
    const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const patch = {
      primaryColor: rand(STITCH_SWATCHES),
      finish: rand(PAINT_FINISHES).id,
      rimStyle: rand(RIM_STYLES).id,
      rimColor: rand(['#d8e2ec', '#1a202c', '#FFD000', '#00E5FF', '#FF1E56']),
      caliperColor: rand(STITCH_SWATCHES),
      accentColor: rand(['#00E5FF', '#FFD000', '#FF6B00', '#FF1E56', '#00E676']),
      boostThemeId: rand(BOOST_THEMES).id,
      customBoostColor: '',
    };
    this._patchLoadout(patch);
    this.rig?.setPrimaryColor?.(patch.primaryColor);
    this.rig?.setFinish?.(patch.finish);
    this.rig?.setRimStyle?.(patch.rimStyle);
    this.rig?.setRimColor?.(patch.rimColor);
    this.rig?.setCaliperColor?.(patch.caliperColor);
    this._applyAccentVisual(patch.accentColor);
    this.rig?.setFlameTheme?.(BOOST_THEMES.find((t) => t.id === patch.boostThemeId) ?? BOOST_THEMES[0]);
    this._syncAllUI();
  }

  resetCurrentCar() {
    this.loadout = this.save.resetCarLoadout(this.carId);
    this._rebuildShowroomCar(true);
  }

  _savePreset(slot) { this._flushDecalPersist(); this.save.savePreset(slot, this.carId); this._syncPresetButtons(); this._showToast(`SAVED TO P${slot + 1}`); }
  _loadPreset(slot) {
    const loaded = this.save.loadPreset(slot);
    if (!loaded) return;
    this.carId = normalizeCarId(loaded.carId);
    this.loadout = loaded.loadout;
    this._rebuildShowroomCar(true);
    this._syncPresetButtons();
  }
  _patchLoadout(patch) { this.loadout = this.save.updateCarLoadout(this.carId, patch); }
  _applyAccentVisual(hex) { this.rig?.setAccentColor?.(hex); this._ledRingMat.color.set(hex); this._ledRingMat.emissive.set(hex); }

  _scheduleDecalPersist() {
    clearTimeout(this._decalSaveTimer);
    this._decalSaveTimer = setTimeout(() => this._flushDecalPersist(), 260);
  }
  _flushDecalPersist() {
    clearTimeout(this._decalSaveTimer);
    this._decalSaveTimer = null;
    if (!this.rig) return;
    this._patchLoadout({ decals: this.sprayTool.exportDecals() });
  }

  async _rebuildShowroomCar(animate = true) {
    const seq = ++this._loadSeq;
    let rig;
    if (this.carId === '__custom__' && this._customGLB?.file) {
      const loaded = await GLBCarLoader.loadFromFile(this._customGLB.file);
      rig = autoRigGLBCar('__custom__', loaded.scene, {
        calibration: this._customGLB.calibration,
        config: this.loadout,
        targetLength: 4.55,
      });
    } else {
      rig = await resolveCarRig(
        this.carId,
        { ...this.loadout, anisotropy: 8 },
        this._calOverrides[this.carId],
      );
    }
    if (seq !== this._loadSeq || !this.active) {
      this._disposeRigObject(rig);
      return;
    }
    this._disposeShowroomCar();
    this._mountShowroomRig(rig, animate);
  }

  _mountShowroomRig(rig, animate) {
    this._baseY = -rig.boundingBox.min.y;
    rig.root.position.set(0, this._baseY, 0);
    this.turntable.add(rig.root);
    this.rig = rig;
    this._applyAccentVisual(this.loadout.accentColor);
    if (Array.isArray(this.loadout.decals) && this.loadout.decals.length > 0) {
      applyDecalsToRig(rig, this.loadout.decals);
    }
    this.sprayTool.setCarRig(rig);
    if (animate) this.animator.animateCarDrop(rig.root, this._baseY, this._keyLight, 102);
    this._syncAllUI();
  }

  _disposeRigObject(rig) {
    if (!rig) return;
    clearRigDecals(rig);
    if (!rig.isGLB) {
      const geos = new Set();
      rig.root.traverse((o) => { if (o.geometry) geos.add(o.geometry); });
      for (const g of geos) { g.disposeBoundsTree?.(); g.dispose(); }
    }
    for (const m of new Set(rig.ownedMaterials)) m?.dispose?.();
    rig.root.removeFromParent();
  }

  _disposeShowroomCar() {
    if (!this.rig) return;
    const old = this.rig;
    this.rig = null;
    this.sprayTool.setCarRig(null);
    this._disposeRigObject(old);
  }

  update(dt) {
    if (!this.active) return;
    if (this.spinEnabled && this.activeTab !== 'spray') this.turntable.rotation.y += dt * 0.28;
    if (this.rig) {
      for (const flame of this.rig.flames) {
        flame.visible = this.testBoost;
        if (this.testBoost) flame.scale.set(1, 1, 0.95 + Math.random() * 0.25);
      }
      if (this.rig.boostLight) this.rig.boostLight.intensity = this.testBoost ? 8.5 + Math.random() * 2 : 0;
    }
    this.cameraCtrl.update(dt);
  }

  _syncAllUI() {
    const meta = getCarMeta(this.carId);
    for (const c of this.el.querySelectorAll('.gg-car-chip')) c.classList.toggle('is-active', c.dataset.carId === this.carId);
    const pill = this.el.querySelector('#gg-src-pill');
    if (pill) {
      pill.textContent = this.rig?.isGLB ? 'GLB 3D' : 'FALLBACK';
      pill.classList.toggle('is-fallback', !this.rig?.isGLB);
    }
    this.el.querySelector('#gg-detail-name').textContent = this.carId === '__custom__' ? 'CUSTOM GLB' : meta.name;
    this.el.querySelector('#gg-detail-sub').textContent = this.carId === '__custom__' ? 'DRAG & DROP IMPORT' : `${meta.codename} • ${meta.classLabel.toUpperCase()}`;
    this.el.querySelector('#gg-detail-tag').textContent = meta.tagline;
    this.el.querySelector('#gg-stats').innerHTML = [
      ['HANDLING', meta.stats.handling, ''],
      ['ARMOR', meta.stats.armor, 'is-cyan'],
      ['AERO', meta.stats.aero, ''],
      ['TURBO', meta.stats.turbo, 'is-cyan'],
    ].map(([k, v, cls]) => `<div class="gg-stat-row"><span>${k}</span><div class="gg-bar ${cls}"><i style="width:${v}%"></i></div><b>${v}</b></div>`).join('');

    const lo = this.loadout;
    if (lo.primaryColor) this.el.querySelector('#gg-primary-col').value = lo.primaryColor;
    this.el.querySelector('#gg-finish').value = lo.finish;
    this.el.querySelector('#gg-pigment-fin').textContent = lo.finish.toUpperCase();
    const pc = this.el.querySelector('#gg-paint-count');
    if (pc) pc.textContent = `${this.rig?.paintableMeshes?.length ?? 0} MESH`;

    this._syncSprayUI();
    this._syncFXUI();
    this._syncCamButtons();
    this._syncCalibrationUI();
  }

  _syncCalibrationUI() {
    if (!this.rig?.getCalibrationJSON) return;
    const cal = this.rig.getCalibrationJSON();
    this.el.querySelector('#gg-cal-rot-val').textContent = `${Math.round((cal.rotationY * 180) / Math.PI)}°`;
    this.el.querySelector('#gg-cal-sc-val').textContent = `${cal.scaleMultiplier.toFixed(2)}×`;
    this.el.querySelector('#gg-cal-sc').value = String(cal.scaleMultiplier);
    this.el.querySelector('#gg-cal-y-val').textContent = cal.yOffset.toFixed(2);
    this.el.querySelector('#gg-cal-y').value = String(cal.yOffset);
    this.el.querySelector('#gg-cal-info').textContent = `Wheels: ${this.rig.wheelAssemblies?.length ?? 0} · Paintable: ${this.rig.paintableMeshes?.length ?? 0}`;
  }

  _syncSprayUI() {
    for (const b of this.el.querySelectorAll('[data-tool]')) b.classList.toggle('is-active', b.dataset.tool === this.sprayTool.tool);
    for (const b of this.el.querySelectorAll('[data-stencil]')) b.classList.toggle('is-active', b.dataset.stencil === this.sprayTool.stencil);
    this.el.querySelector('#gg-stencil-field').style.opacity = this.sprayTool.tool === 'stencil' ? '1' : '0.68';
    const mirBtn = this.el.querySelector('#gg-mirror-btn');
    mirBtn.classList.toggle('is-off', !this.sprayTool.mirror);
    this.el.querySelector('#gg-mirror-label').textContent = `MIRROR L ↔ R : ${this.sprayTool.mirror ? 'ON' : 'OFF'}`;
  }

  _syncFXUI() {
    const lo = this.loadout;
    for (const b of this.el.querySelectorAll('[data-rim]')) b.classList.toggle('is-active', b.dataset.rim === lo.rimStyle);
    for (const b of this.el.querySelectorAll('[data-boost]')) b.classList.toggle('is-active', !lo.customBoostColor && b.dataset.boost === lo.boostThemeId);
    this.el.querySelector('#gg-rim-col').value = lo.rimColor;
    this.el.querySelector('#gg-cal-col').value = lo.caliperColor;
    this.el.querySelector('#gg-acc-col').value = lo.accentColor;
    if (lo.customBoostColor) this.el.querySelector('#gg-boost-custom').value = lo.customBoostColor;
  }

  _syncCamButtons() { for (const b of this.el.querySelectorAll('[data-cam]')) b.classList.toggle('is-on', b.dataset.cam === this._activeCamPreset); }
  _syncStageButtons() {
    const spin = this.el.querySelector('#gg-spin-btn');
    if (spin) spin.textContent = `SPIN: ${this.spinEnabled ? 'ON' : 'OFF'}`;
    const boost = this.el.querySelector('#gg-boost-test');
    if (boost) { boost.classList.toggle('is-on', this.testBoost); boost.querySelector('.unskew').textContent = this.testBoost ? 'STOP BOOST' : 'TEST BOOST'; }
  }
  _syncPresetButtons() {
    for (const b of this.el.querySelectorAll('.gg-preset-load')) {
      const slot = Number(b.dataset.slot); const p = this.save.getPreset(slot);
      b.textContent = p ? `P${slot + 1}: ${getCarMeta(p.carId).name.slice(0, 8)}` : `P${slot + 1}: EMPTY`;
    }
  }

  dispose() {
    clearTimeout(this._decalSaveTimer);
    clearTimeout(this._toastTimer);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('dragover', this._onDragOver);
    window.removeEventListener('dragleave', this._onDragLeave);
    window.removeEventListener('drop', this._onDrop);
    this.close();
    this.animator.dispose();
    this.sprayTool.dispose();
    const geos = new Set(); const mats = new Set();
    this.group.traverse((o) => { if (o.geometry) geos.add(o.geometry); if (o.material) mats.add(o.material); });
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
    this._domeTex?.dispose();
    this.group.removeFromParent();
    this.el.remove();
  }
}
