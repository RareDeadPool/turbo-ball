import * as THREE from 'three';
import { ARSENAL_CARS, buildArsenalCar, getCarMeta } from '../graphics/cars/CarRegistry.js';
import { BOOST_THEMES, RIM_STYLES } from '../graphics/cars/CarPartsLibrary.js';
import { LIVERY_DESIGNS, PAINT_FINISHES } from '../graphics/paint/CarPaintEngine.js';
import { SPRAY_TOOLS, STENCIL_ICONS, SprayPaintTool } from '../graphics/paint/SprayPaintTool.js';

const QUICK_SWATCHES = [
  '#ffffff', '#141922', '#146ee0', '#00c8ff', '#e85d14',
  '#ff2a4d', '#ffd426', '#22e07a', '#9b4dff', '#ff5cc8',
];

const CAMERA_PRESETS = Object.freeze([
  Object.freeze({ id: 'hero', label: '3/4 Hero', pos: [4.8, 2.05, 5.2], target: [-0.95, 0.72, 0.0] }),
  Object.freeze({ id: 'top', label: 'Top / Hood', pos: [0.0, 6.2, 1.5], target: [-0.35, 0.65, 0.0] }),
  Object.freeze({ id: 'left', label: 'Left Side', pos: [-6.0, 1.35, 0.2], target: [0.0, 0.68, 0.0] }),
  Object.freeze({ id: 'right', label: 'Right Side', pos: [6.0, 1.35, 0.2], target: [0.0, 0.68, 0.0] }),
  Object.freeze({ id: 'rear', label: 'Rear Boost', pos: [2.9, 1.65, -5.6], target: [-0.4, 0.72, 0.0] }),
  Object.freeze({ id: 'orbit', label: 'Free Orbit', pos: null, target: null }),
]);

/**
 * Cinematic 3D Arsenal & Custom Paint Garage Showroom.
 * - Dedicated dark studio cyclorama, rotating metallic turntable, LED perimeter ring & 3-point rig
 * - 8 selectable Arsenal cars with drop-in swap animation & cosmetic stat bars
 * - Full Paint & Livery editor (7 finishes, 11 liveries, gradient toggle, wear/grime)
 * - Interactive 3D Raycast Spray Studio (Airbrush, Marker, Splatter, Stencil, Eraser, L<->R symmetry)
 * - Wheels & FX editor (4 rim styles, rim/caliper/accent colors, 5 boost themes + custom)
 * - 3 persistent Preset slots, Randomize, Reset Car & Equip-to-Match flow
 */
export class ArsenalGarage {
  constructor(rootEl, saveManager, cameraController, rendererDomEl, callbacks = {}) {
    this.root = rootEl;
    this.save = saveManager;
    this.cameraCtrl = cameraController;
    this.domEl = rendererDomEl;
    this.cb = {
      onExit: callbacks.onExit ?? (() => {}),
    };

    this.active = false;
    this.activeTab = 'chassis';
    this.carId = saveManager.selectedCarId;
    this.loadout = saveManager.getCarLoadout(this.carId);
    this.rig = null;
    this.spinEnabled = true;
    this.testBoost = false;
    this._swapAnim = 1;
    this._spraySaveTimer = null;
    this._camGoalPos = new THREE.Vector3();
    this._camGoalTarget = new THREE.Vector3();
    this._camTransitioning = false;
    this._activeCamPreset = 'hero';
    this._onOrbitStart = () => {
      this._camTransitioning = false;
      this._activeCamPreset = 'orbit';
      this._syncCamButtons();
    };

    this.sprayTool = new SprayPaintTool(cameraController.getCamera(), rendererDomEl);
    this._buildShowroom();
    this._buildUI();
    this.sprayTool.attach(() => this._scheduleSprayPersist());
  }

  _buildShowroom() {
    this.group = new THREE.Group();
    this.group.name = 'arsenal-garage-showroom';
    this.group.visible = false;

    // Dark radial studio cyclorama backdrop
    const domeCanvas = document.createElement('canvas');
    domeCanvas.width = 512;
    domeCanvas.height = 256;
    const dg = domeCanvas.getContext('2d');
    const bg = dg.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0.0, '#070b12');
    bg.addColorStop(0.45, '#131d2b');
    bg.addColorStop(0.56, '#1f2e42');
    bg.addColorStop(0.65, '#0c1118');
    bg.addColorStop(1.0, '#05070a');
    dg.fillStyle = bg;
    dg.fillRect(0, 0, 512, 256);
    // Overhead softbox reflection streaks so car clearcoat gleams realistically
    dg.fillStyle = 'rgba(210,235,255,0.42)';
    dg.fillRect(60, 42, 130, 8);
    dg.fillRect(310, 42, 140, 8);
    dg.fillStyle = 'rgba(255,195,120,0.22)';
    dg.fillRect(195, 118, 120, 6);
    this._domeTex = new THREE.CanvasTexture(domeCanvas);
    this._domeTex.colorSpace = THREE.SRGBColorSpace;

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(42, 32, 20),
      new THREE.MeshBasicMaterial({ map: this._domeTex, side: THREE.BackSide, fog: false }),
    );
    dome.name = 'garage-dome';
    this.group.add(dome);

    // Wide matte-slate showroom floor
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(30, 64),
      new THREE.MeshStandardMaterial({ color: '#0d131b', roughness: 0.56, metalness: 0.35 }),
    );
    floor.rotation.x = -Math.PI * 0.5;
    floor.position.y = -0.34;
    floor.receiveShadow = true;
    this.group.add(floor);

    // Rotating turntable pedestal (top surface exact y = 0)
    this.turntable = new THREE.Group();
    this.turntable.name = 'garage-turntable';
    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(4.05, 4.45, 0.34, 64),
      new THREE.MeshStandardMaterial({ color: '#1b2430', roughness: 0.34, metalness: 0.72 }),
    );
    deck.position.y = -0.17;
    deck.receiveShadow = true;
    const trim = new THREE.Mesh(
      new THREE.TorusGeometry(3.45, 0.025, 8, 96),
      new THREE.MeshStandardMaterial({ color: '#394a5e', roughness: 0.35, metalness: 0.85 }),
    );
    trim.rotation.x = Math.PI * 0.5;
    trim.position.y = 0.005;
    this.turntable.add(deck, trim);

    this._ledRingMat = new THREE.MeshStandardMaterial({
      color: '#4ec0ff',
      emissive: '#4ec0ff',
      emissiveIntensity: 2.2,
      roughness: 0.25,
      metalness: 0.1,
    });
    const ledRing = new THREE.Mesh(new THREE.TorusGeometry(4.08, 0.042, 12, 96), this._ledRingMat);
    ledRing.rotation.x = Math.PI * 0.5;
    ledRing.position.y = -0.02;
    this.group.add(ledRing, this.turntable);

    // Studio 3-point lighting rig (shadows enabled)
    const hemi = new THREE.HemisphereLight('#c8dff8', '#141a24', 0.65);
    const key = new THREE.SpotLight('#fff6ea', 95, 36, Math.PI * 0.28, 0.45, 1.4);
    key.position.set(5.5, 9.5, 6.2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0004;
    key.target.position.set(0, 0.6, 0);

    const fillL = new THREE.DirectionalLight('#6cb8ff', 1.35);
    fillL.position.set(-9, 4.2, -5.5);
    const rimR = new THREE.DirectionalLight('#ffae68', 0.95);
    rimR.position.set(7.5, 3.8, -7.5);
    this.group.add(hemi, key, key.target, fillL, rimR);

    // Add SprayPaintTool 3D cursor ring into showroom space
    this.group.add(this.sprayTool.cursorRing);
  }

  _buildUI() {
    this.el = document.createElement('div');
    this.el.className = 'tb-overlay tb-garage-overlay';
    this.el.innerHTML = `
      <aside class="gg-panel">
        <div class="gg-header">
          <div>
            <div class="tb-kicker">TURBOBALL WORKSHOP</div>
            <h2 class="gg-title">ARSENAL <span>GARAGE</span></h2>
          </div>
          <div class="gg-car-badge">
            <div id="gg-car-code" class="gg-code">MK-IV</div>
            <div id="gg-car-class" class="gg-class">Armored Muscle</div>
          </div>
        </div>

        <nav class="gg-tabs">
          <button type="button" class="gg-tab is-active" data-tab="chassis">CHASSIS</button>
          <button type="button" class="gg-tab" data-tab="paint">PAINT &amp; LIVERY</button>
          <button type="button" class="gg-tab" data-tab="spray">SPRAY STUDIO</button>
          <button type="button" class="gg-tab" data-tab="fx">WHEELS &amp; FX</button>
        </nav>

        <div class="gg-body">
          <section class="gg-tab-pane is-open" data-pane="chassis">
            <div class="gg-car-grid" id="gg-car-grid"></div>
            <div class="gg-car-detail">
              <div class="gg-detail-name" id="gg-detail-name">TERMINATOR</div>
              <div class="gg-detail-tag" id="gg-detail-tag"></div>
              <div class="gg-stats" id="gg-stats"></div>
            </div>
          </section>

          <section class="gg-tab-pane" data-pane="paint">
            <div class="tb-field">
              <div class="tb-label">PRIMARY PAINT</div>
              <div class="gg-color-row">
                <input type="color" id="gg-primary-col" class="gg-color-pick" />
                <div class="gg-mini-swatches" id="gg-primary-sw"></div>
              </div>
            </div>
            <div class="tb-field">
              <div class="tb-label">SECONDARY / LIVERY COLOR</div>
              <div class="gg-color-row">
                <input type="color" id="gg-secondary-col" class="gg-color-pick" />
                <div class="gg-mini-swatches" id="gg-secondary-sw"></div>
              </div>
            </div>
            <div class="tb-field tb-row-check">
              <label><input type="checkbox" id="gg-gradient" /> Front-to-Rear Gradient Blend</label>
            </div>
            <div class="tb-field">
              <div class="tb-label">PAINT FINISH</div>
              <select id="gg-finish" class="gg-select"></select>
            </div>
            <div class="tb-field">
              <div class="tb-label">LIVERY DESIGN</div>
              <select id="gg-livery" class="gg-select"></select>
            </div>
            <div class="tb-field">
              <div class="tb-label">LIVERY OPACITY <b id="gg-liv-op-val">92%</b></div>
              <input type="range" id="gg-liv-op" min="0" max="100" step="1" class="tb-slider" />
            </div>
            <div class="tb-field">
              <div class="tb-label">LIVERY SCALE <b id="gg-liv-sc-val">1.0×</b></div>
              <input type="range" id="gg-liv-sc" min="0.5" max="2.0" step="0.05" class="tb-slider" />
            </div>
            <div class="tb-field">
              <div class="tb-label">WEAR &amp; GRIME <b id="gg-wear-val">35%</b></div>
              <input type="range" id="gg-wear" min="0" max="100" step="1" class="tb-slider" />
            </div>
          </section>

          <section class="gg-tab-pane" data-pane="spray">
            <div class="gg-spray-hint">Left-Drag Car: Paint · Right-Drag: Orbit · Scroll: Zoom · Ctrl+Z: Undo</div>
            <div class="tb-field">
              <div class="tb-label">TOOL</div>
              <div class="gg-chip-grid" id="gg-spray-tools"></div>
            </div>
            <div class="tb-field" id="gg-stencil-field">
              <div class="tb-label">STENCIL STAMP</div>
              <div class="gg-chip-grid" id="gg-stencils"></div>
              <div class="tb-label" style="margin-top:8px">STENCIL ANGLE <b id="gg-st-ang-val">0°</b></div>
              <input type="range" id="gg-st-ang" min="-180" max="180" step="5" class="tb-slider" />
            </div>
            <div class="tb-field">
              <div class="tb-label">SPRAY COLOR</div>
              <div class="gg-color-row">
                <input type="color" id="gg-spray-col" class="gg-color-pick" value="#ff4a6e" />
                <div class="gg-mini-swatches" id="gg-spray-sw"></div>
              </div>
            </div>
            <div class="tb-field">
              <div class="tb-label">BRUSH SIZE <b id="gg-br-sz-val">38 px</b></div>
              <input type="range" id="gg-br-sz" min="8" max="110" step="1" class="tb-slider" />
            </div>
            <div class="tb-field">
              <div class="tb-label">OPACITY / FLOW <b id="gg-br-fl-val">72%</b></div>
              <input type="range" id="gg-br-fl" min="10" max="100" step="1" class="tb-slider" />
            </div>
            <div class="tb-field tb-row-check">
              <label><input type="checkbox" id="gg-mirror" checked /> Mirror Symmetry (L ↔ R)</label>
            </div>
            <div class="gg-btn-row-3">
              <button type="button" class="tb-sec" id="gg-undo">UNDO</button>
              <button type="button" class="tb-sec" id="gg-redo">REDO</button>
              <button type="button" class="tb-sec gg-danger" id="gg-clear-spray">CLEAR</button>
            </div>
          </section>

          <section class="gg-tab-pane" data-pane="fx">
            <div class="tb-field">
              <div class="tb-label">RIM STYLE</div>
              <div class="gg-chip-grid gg-cols-2" id="gg-rim-styles"></div>
            </div>
            <div class="tb-field">
              <div class="tb-label">RIM FINISH COLOR</div>
              <div class="gg-color-row">
                <input type="color" id="gg-rim-col" class="gg-color-pick" />
                <div class="gg-mini-swatches" id="gg-rim-sw"></div>
              </div>
            </div>
            <div class="tb-field">
              <div class="tb-label">BRAKE CALIPER COLOR</div>
              <div class="gg-color-row">
                <input type="color" id="gg-cal-col" class="gg-color-pick" />
                <div class="gg-mini-swatches" id="gg-cal-sw"></div>
              </div>
            </div>
            <div class="tb-field">
              <div class="tb-label">LED / TRIM ACCENT</div>
              <div class="gg-color-row">
                <input type="color" id="gg-acc-col" class="gg-color-pick" />
                <div class="gg-mini-swatches" id="gg-acc-sw"></div>
              </div>
            </div>
            <div class="tb-field">
              <div class="tb-label">BOOST FLAME THEME</div>
              <div class="gg-chip-grid gg-cols-2" id="gg-boost-themes"></div>
            </div>
            <div class="tb-field">
              <div class="tb-label">CUSTOM BOOST OVERRIDE (optional)</div>
              <div class="gg-color-row">
                <input type="color" id="gg-boost-custom" class="gg-color-pick" value="#00c8ff" />
                <button type="button" class="tb-sec gg-inline-btn" id="gg-boost-clear">USE THEME</button>
              </div>
            </div>
          </section>
        </div>
      </aside>

      <div class="gg-stage-hud">
        <div class="gg-cam-bar" id="gg-cam-bar"></div>
        <div class="gg-stage-toggles">
          <button type="button" class="gg-pill is-on" id="gg-spin-btn">TURNTABLE: ON</button>
          <button type="button" class="gg-pill" id="gg-boost-test">TEST BOOST</button>
        </div>
      </div>

      <footer class="gg-bottom-bar">
        <div class="gg-presets" id="gg-presets"></div>
        <div class="gg-actions">
          <button type="button" class="tb-sec" id="gg-randomize">RANDOMIZE</button>
          <button type="button" class="tb-sec" id="gg-reset-car">RESET CAR</button>
          <button type="button" class="tb-cta gg-equip" id="gg-equip-btn">EQUIP &amp; BACK TO MENU</button>
        </div>
      </footer>
    `;

    this._populateControls();
    this._wireEvents();
    this.root.appendChild(this.el);
  }

  _populateControls() {
    // 8 Car Cards
    const grid = this.el.querySelector('#gg-car-grid');
    for (const meta of ARSENAL_CARS) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'gg-car-card';
      card.dataset.carId = meta.id;
      card.innerHTML = `<div class="gg-card-name">${meta.name}</div><div class="gg-card-sub">${meta.classLabel}</div>`;
      card.addEventListener('click', () => this.selectCar(meta.id));
      grid.appendChild(card);
    }

    // Finishes & Liveries
    const finSel = this.el.querySelector('#gg-finish');
    for (const f of PAINT_FINISHES) {
      const opt = document.createElement('option');
      opt.value = f.id;
      opt.textContent = f.label;
      finSel.appendChild(opt);
    }
    const livSel = this.el.querySelector('#gg-livery');
    for (const l of LIVERY_DESIGNS) {
      const opt = document.createElement('option');
      opt.value = l.id;
      opt.textContent = l.label;
      livSel.appendChild(opt);
    }

    // Spray tools & stencils
    const toolWrap = this.el.querySelector('#gg-spray-tools');
    for (const t of SPRAY_TOOLS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gg-chip';
      b.dataset.tool = t.id;
      b.textContent = t.label;
      b.addEventListener('click', () => {
        this.sprayTool.tool = t.id;
        this._syncSprayUI();
      });
      toolWrap.appendChild(b);
    }
    const stWrap = this.el.querySelector('#gg-stencils');
    for (const s of STENCIL_ICONS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gg-chip';
      b.dataset.stencil = s;
      b.textContent = s.toUpperCase();
      b.addEventListener('click', () => {
        this.sprayTool.stencil = s;
        this.sprayTool.tool = 'stencil';
        this._syncSprayUI();
      });
      stWrap.appendChild(b);
    }

    // Rim styles & boost themes
    const rimWrap = this.el.querySelector('#gg-rim-styles');
    for (const r of RIM_STYLES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gg-chip';
      b.dataset.rim = r.id;
      b.textContent = r.label;
      b.addEventListener('click', () => {
        this._patchLoadout({ rimStyle: r.id });
        this.rig?.setRimStyle(r.id);
        this._syncFXUI();
      });
      rimWrap.appendChild(b);
    }
    const btWrap = this.el.querySelector('#gg-boost-themes');
    for (const bt of BOOST_THEMES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gg-chip';
      b.dataset.boost = bt.id;
      b.innerHTML = `<span class="gg-dot" style="background:linear-gradient(135deg,${bt.inner},${bt.outer})"></span>${bt.label}`;
      b.addEventListener('click', () => {
        this._patchLoadout({ boostThemeId: bt.id, customBoostColor: '' });
        this.rig?.setFlameTheme(bt);
        this._syncFXUI();
      });
      btWrap.appendChild(b);
    }

    // Quick color swatch bars
    const bindSwatches = (selector, onPick) => {
      const wrap = this.el.querySelector(selector);
      for (const hex of QUICK_SWATCHES) {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = 'gg-mini-sw';
        sw.style.background = hex;
        sw.title = hex;
        sw.addEventListener('click', () => onPick(hex));
        wrap.appendChild(sw);
      }
    };
    bindSwatches('#gg-primary-sw', (hex) => {
      this._patchLoadout({ primaryColor: hex });
      this.rig?.paintEngine.updateConfig({ primaryColor: hex });
      this.el.querySelector('#gg-primary-col').value = hex;
    });
    bindSwatches('#gg-secondary-sw', (hex) => {
      this._patchLoadout({ secondaryColor: hex });
      this.rig?.paintEngine.updateConfig({ secondaryColor: hex });
      this.el.querySelector('#gg-secondary-col').value = hex;
    });
    bindSwatches('#gg-spray-sw', (hex) => {
      this.sprayTool.color = hex;
      this.el.querySelector('#gg-spray-col').value = hex;
    });
    bindSwatches('#gg-rim-sw', (hex) => {
      this._patchLoadout({ rimColor: hex });
      this.rig?.setRimColor(hex);
      this.el.querySelector('#gg-rim-col').value = hex;
    });
    bindSwatches('#gg-cal-sw', (hex) => {
      this._patchLoadout({ caliperColor: hex });
      this.rig?.setCaliperColor(hex);
      this.el.querySelector('#gg-cal-col').value = hex;
    });
    bindSwatches('#gg-acc-sw', (hex) => {
      this._patchLoadout({ accentColor: hex });
      this._applyAccentVisual(hex);
      this.el.querySelector('#gg-acc-col').value = hex;
    });

    // Camera preset chips
    const camBar = this.el.querySelector('#gg-cam-bar');
    for (const p of CAMERA_PRESETS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gg-pill';
      b.dataset.cam = p.id;
      b.textContent = p.label;
      b.addEventListener('click', () => this.setCameraPreset(p.id));
      camBar.appendChild(b);
    }

    // Preset slots 1/2/3
    const presetWrap = this.el.querySelector('#gg-presets');
    for (let i = 0; i < 3; i++) {
      const group = document.createElement('div');
      group.className = 'gg-preset-slot';
      const loadBtn = document.createElement('button');
      loadBtn.type = 'button';
      loadBtn.className = 'gg-pill gg-preset-load';
      loadBtn.dataset.slot = String(i);
      loadBtn.textContent = `P${i + 1}`;
      loadBtn.addEventListener('click', () => this._loadPreset(i));

      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'gg-pill gg-preset-save';
      saveBtn.textContent = 'SAVE';
      saveBtn.title = `Save current build to Preset ${i + 1}`;
      saveBtn.addEventListener('click', () => this._savePreset(i));
      group.append(loadBtn, saveBtn);
      presetWrap.appendChild(group);
    }
  }

  _wireEvents() {
    for (const tab of this.el.querySelectorAll('.gg-tab')) {
      tab.addEventListener('click', () => this.setTab(tab.dataset.tab));
    }

    // Paint inputs
    this.el.querySelector('#gg-primary-col').addEventListener('input', (e) => {
      this._patchLoadout({ primaryColor: e.target.value });
      this.rig?.paintEngine.updateConfig({ primaryColor: e.target.value });
    });
    this.el.querySelector('#gg-secondary-col').addEventListener('input', (e) => {
      this._patchLoadout({ secondaryColor: e.target.value });
      this.rig?.paintEngine.updateConfig({ secondaryColor: e.target.value });
    });
    this.el.querySelector('#gg-gradient').addEventListener('change', (e) => {
      this._patchLoadout({ useGradient: e.target.checked });
      this.rig?.paintEngine.updateConfig({ useGradient: e.target.checked });
    });
    this.el.querySelector('#gg-finish').addEventListener('change', (e) => {
      this._patchLoadout({ finish: e.target.value });
      this.rig?.paintEngine.updateConfig({ finish: e.target.value });
    });
    this.el.querySelector('#gg-livery').addEventListener('change', (e) => {
      this._patchLoadout({ livery: e.target.value });
      this.rig?.paintEngine.updateConfig({ livery: e.target.value });
    });
    this.el.querySelector('#gg-liv-op').addEventListener('input', (e) => {
      const v = Number(e.target.value) / 100;
      this.el.querySelector('#gg-liv-op-val').textContent = `${e.target.value}%`;
      this._patchLoadout({ liveryOpacity: v });
      this.rig?.paintEngine.updateConfig({ liveryOpacity: v });
    });
    this.el.querySelector('#gg-liv-sc').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      this.el.querySelector('#gg-liv-sc-val').textContent = `${v.toFixed(2)}×`;
      this._patchLoadout({ liveryScale: v });
      this.rig?.paintEngine.updateConfig({ liveryScale: v });
    });
    this.el.querySelector('#gg-wear').addEventListener('input', (e) => {
      const v = Number(e.target.value) / 100;
      this.el.querySelector('#gg-wear-val').textContent = `${e.target.value}%`;
      this._patchLoadout({ wear: v });
      this.rig?.paintEngine.updateConfig({ wear: v });
    });

    // Spray Studio inputs
    this.el.querySelector('#gg-spray-col').addEventListener('input', (e) => {
      this.sprayTool.color = e.target.value;
    });
    this.el.querySelector('#gg-br-sz').addEventListener('input', (e) => {
      this.sprayTool.size = Number(e.target.value);
      this.el.querySelector('#gg-br-sz-val').textContent = `${e.target.value} px`;
    });
    this.el.querySelector('#gg-br-fl').addEventListener('input', (e) => {
      this.sprayTool.flow = Number(e.target.value) / 100;
      this.el.querySelector('#gg-br-fl-val').textContent = `${e.target.value}%`;
    });
    this.el.querySelector('#gg-st-ang').addEventListener('input', (e) => {
      this.sprayTool.stencilAngle = Number(e.target.value);
      this.el.querySelector('#gg-st-ang-val').textContent = `${e.target.value}°`;
    });
    this.el.querySelector('#gg-mirror').addEventListener('change', (e) => {
      this.sprayTool.mirror = e.target.checked;
    });
    this.el.querySelector('#gg-undo').addEventListener('click', () => this.sprayTool.undo());
    this.el.querySelector('#gg-redo').addEventListener('click', () => this.sprayTool.redo());
    this.el.querySelector('#gg-clear-spray').addEventListener('click', () => this.sprayTool.clearLayer());

    // Wheels & FX color pickers
    this.el.querySelector('#gg-rim-col').addEventListener('input', (e) => {
      this._patchLoadout({ rimColor: e.target.value });
      this.rig?.setRimColor(e.target.value);
    });
    this.el.querySelector('#gg-cal-col').addEventListener('input', (e) => {
      this._patchLoadout({ caliperColor: e.target.value });
      this.rig?.setCaliperColor(e.target.value);
    });
    this.el.querySelector('#gg-acc-col').addEventListener('input', (e) => {
      this._patchLoadout({ accentColor: e.target.value });
      this._applyAccentVisual(e.target.value);
    });
    this.el.querySelector('#gg-boost-custom').addEventListener('input', (e) => {
      this._patchLoadout({ customBoostColor: e.target.value });
      this.rig?.setFlameTheme({ inner: '#fff8ea', outer: e.target.value });
      this._syncFXUI();
    });
    this.el.querySelector('#gg-boost-clear').addEventListener('click', () => {
      this._patchLoadout({ customBoostColor: '' });
      const theme = BOOST_THEMES.find((t) => t.id === this.loadout.boostThemeId) ?? BOOST_THEMES[0];
      this.rig?.setFlameTheme(theme);
      this._syncFXUI();
    });

    // Stage toggles & bottom action bar
    this.el.querySelector('#gg-spin-btn').addEventListener('click', () => {
      this.spinEnabled = !this.spinEnabled;
      this._syncStageButtons();
    });
    this.el.querySelector('#gg-boost-test').addEventListener('click', () => {
      this.testBoost = !this.testBoost;
      this._syncStageButtons();
    });
    this.el.querySelector('#gg-randomize').addEventListener('click', () => this.randomize());
    this.el.querySelector('#gg-reset-car').addEventListener('click', () => this.resetCurrentCar());
    this.el.querySelector('#gg-equip-btn').addEventListener('click', () => {
      this._flushSprayPersist();
      this.cb.onExit();
    });
  }

  open() {
    this.active = true;
    this.group.visible = true;
    this.carId = this.save.selectedCarId;
    this.loadout = this.save.getCarLoadout(this.carId);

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
    this._rebuildShowroomCar(false);
    this.setTab(this.activeTab);
    this.setCameraPreset('hero', true);
    this._syncPresetButtons();
    this._syncStageButtons();
  }

  close() {
    if (!this.active) return;
    this._flushSprayPersist();
    this.active = false;
    this.sprayTool.setEnabled(false);
    this.sprayTool.setCarRig(null);
    this.group.visible = false;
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
    this.activeTab = tabId;
    for (const btn of this.el.querySelectorAll('.gg-tab')) {
      btn.classList.toggle('is-active', btn.dataset.tab === tabId);
    }
    for (const pane of this.el.querySelectorAll('.gg-tab-pane')) {
      pane.classList.toggle('is-open', pane.dataset.pane === tabId);
    }

    const inSpray = this.active && tabId === 'spray';
    this.sprayTool.setEnabled(inSpray);
    if (inSpray) {
      this.spinEnabled = false;
      this._syncStageButtons();
    }
    // In Spray Studio, reserve Left-Click strictly for painting & Right-Click for Orbit!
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
    if (!p.pos) {
      this._camTransitioning = false;
      return;
    }
    this._camGoalPos.set(...p.pos);
    this._camGoalTarget.set(...p.target);
    if (instant) {
      this.cameraCtrl.setPose(
        { x: p.pos[0], y: p.pos[1], z: p.pos[2] },
        { x: p.target[0], y: p.target[1], z: p.target[2] },
      );
      this._camTransitioning = false;
    } else {
      this._camTransitioning = true;
    }
  }

  selectCar(carId) {
    if (carId === this.carId && this.rig) return;
    this._flushSprayPersist();
    this.carId = carId;
    this.save.setSelectedCarId(carId);
    this.loadout = this.save.getCarLoadout(carId);
    this._rebuildShowroomCar(true);
  }

  randomize() {
    const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const patch = {
      primaryColor: rand(QUICK_SWATCHES),
      secondaryColor: rand(QUICK_SWATCHES),
      useGradient: Math.random() > 0.6,
      finish: rand(PAINT_FINISHES).id,
      livery: rand(LIVERY_DESIGNS).id,
      liveryOpacity: 0.72 + Math.round(Math.random() * 28) / 100,
      liveryScale: Number((0.7 + Math.random() * 0.9).toFixed(2)),
      wear: Number((Math.random() * 0.65).toFixed(2)),
      rimStyle: rand(RIM_STYLES).id,
      rimColor: rand(['#d8e2ec', '#1a202c', '#ffb238', '#4ec0ff', '#ff4a6e']),
      caliperColor: rand(QUICK_SWATCHES),
      accentColor: rand(['#4ec0ff', '#ffa247', '#ff3b5c', '#28e08a', '#b46bff']),
      boostThemeId: rand(BOOST_THEMES).id,
      customBoostColor: '',
    };
    this._patchLoadout(patch);
    this.rig?.paintEngine.updateConfig(patch);
    this.rig?.setRimStyle(patch.rimStyle);
    this.rig?.setRimColor(patch.rimColor);
    this.rig?.setCaliperColor(patch.caliperColor);
    this._applyAccentVisual(patch.accentColor);
    const bt = BOOST_THEMES.find((t) => t.id === patch.boostThemeId) ?? BOOST_THEMES[0];
    this.rig?.setFlameTheme(bt);
    this._syncAllUI();
  }

  resetCurrentCar() {
    this.loadout = this.save.resetCarLoadout(this.carId);
    this._rebuildShowroomCar(true);
  }

  _savePreset(slot) {
    this._flushSprayPersist();
    this.save.savePreset(slot, this.carId);
    this._syncPresetButtons();
  }

  _loadPreset(slot) {
    const loaded = this.save.loadPreset(slot);
    if (!loaded) return;
    this.carId = loaded.carId;
    this.loadout = loaded.loadout;
    this._rebuildShowroomCar(true);
    this._syncPresetButtons();
  }

  _patchLoadout(patch) {
    this.loadout = this.save.updateCarLoadout(this.carId, patch);
  }

  _applyAccentVisual(hex) {
    this.rig?.setAccentColor(hex);
    this._ledRingMat.color.set(hex);
    this._ledRingMat.emissive.set(hex);
  }

  _scheduleSprayPersist() {
    clearTimeout(this._spraySaveTimer);
    this._spraySaveTimer = setTimeout(() => this._flushSprayPersist(), 380);
  }

  _flushSprayPersist() {
    clearTimeout(this._spraySaveTimer);
    this._spraySaveTimer = null;
    if (!this.rig?.paintEngine) return;
    const url = this.rig.paintEngine.exportSprayDataURL();
    if (url !== null) {
      this._patchLoadout({ sprayDataUrl: url });
    }
  }

  _rebuildShowroomCar(animate = true) {
    this._disposeShowroomCar();
    const rig = buildArsenalCar(this.carId, { ...this.loadout, anisotropy: 8 });
    rig.root.position.set(0, -rig.boundingBox.min.y, 0);
    this.turntable.add(rig.root);
    this.rig = rig;
    this._baseY = -rig.boundingBox.min.y;
    this._swapAnim = animate ? 0 : 1;
    this._applyAccentVisual(this.loadout.accentColor);

    if (this.loadout.sprayDataUrl) {
      rig.paintEngine.loadSprayDataURL(this.loadout.sprayDataUrl);
    }
    this.sprayTool.setCarRig(rig);
    this._syncAllUI();
  }

  _disposeShowroomCar() {
    if (!this.rig) return;
    const rig = this.rig;
    this.rig = null;
    this.sprayTool.setCarRig(null);
    const geos = new Set();
    rig.root.traverse((o) => {
      if (o.geometry) geos.add(o.geometry);
    });
    for (const g of geos) g.dispose();
    const mats = new Set(rig.ownedMaterials);
    for (const m of mats) m?.dispose?.();
    rig.root.removeFromParent();
  }

  update(dt) {
    if (!this.active) return;

    if (this.spinEnabled && this.activeTab !== 'spray') {
      this.turntable.rotation.y += dt * 0.28;
    }

    if (this.rig) {
      if (this._swapAnim < 1) {
        this._swapAnim = Math.min(1, this._swapAnim + dt * 4.5);
        const ease = 1 - Math.pow(1 - this._swapAnim, 3);
        this.rig.root.scale.setScalar(0.92 + ease * 0.08);
        this.rig.root.position.y = this._baseY + (1 - ease) * 0.22;
      }
      for (const flame of this.rig.flames) {
        flame.visible = this.testBoost;
        if (this.testBoost) flame.scale.set(1, 1, 0.95 + Math.random() * 0.25);
      }
      if (this.rig.boostLight) {
        this.rig.boostLight.intensity = this.testBoost ? 8.5 + Math.random() * 2 : 0;
      }
    }

    // Smooth camera preset lerp
    const oc = this.cameraCtrl.controls;
    if (this._camTransitioning && oc) {
      const k = 1 - Math.exp(-7 * dt);
      this.cameraCtrl.instance.position.lerp(this._camGoalPos, k);
      oc.target.lerp(this._camGoalTarget, k);
      if (
        this.cameraCtrl.instance.position.distanceTo(this._camGoalPos) < 0.04 &&
        oc.target.distanceTo(this._camGoalTarget) < 0.04
      ) {
        this._camTransitioning = false;
      }
    }
    this.cameraCtrl.update(dt);
  }

  _syncAllUI() {
    const meta = getCarMeta(this.carId);
    for (const c of this.el.querySelectorAll('.gg-car-card')) {
      c.classList.toggle('is-active', c.dataset.carId === this.carId);
    }
    this.el.querySelector('#gg-car-code').textContent = meta.codename;
    this.el.querySelector('#gg-car-class').textContent = meta.classLabel;
    this.el.querySelector('#gg-detail-name').textContent = meta.name;
    this.el.querySelector('#gg-detail-tag').textContent = meta.tagline;
    this.el.querySelector('#gg-stats').innerHTML = [
      ['HANDLING', meta.stats.handling],
      ['ARMOR', meta.stats.armor],
      ['AERO', meta.stats.aero],
      ['TURBO', meta.stats.turbo],
    ]
      .map(([k, v]) => `<div class="gg-stat-row"><span>${k}</span><div class="gg-bar"><i style="width:${v}%"></i></div><b>${v}</b></div>`)
      .join('');

    const lo = this.loadout;
    this.el.querySelector('#gg-primary-col').value = lo.primaryColor;
    this.el.querySelector('#gg-secondary-col').value = lo.secondaryColor;
    this.el.querySelector('#gg-gradient').checked = Boolean(lo.useGradient);
    this.el.querySelector('#gg-finish').value = lo.finish;
    this.el.querySelector('#gg-livery').value = lo.livery;
    this.el.querySelector('#gg-liv-op').value = String(Math.round(lo.liveryOpacity * 100));
    this.el.querySelector('#gg-liv-op-val').textContent = `${Math.round(lo.liveryOpacity * 100)}%`;
    this.el.querySelector('#gg-liv-sc').value = String(lo.liveryScale);
    this.el.querySelector('#gg-liv-sc-val').textContent = `${Number(lo.liveryScale).toFixed(2)}×`;
    this.el.querySelector('#gg-wear').value = String(Math.round(lo.wear * 100));
    this.el.querySelector('#gg-wear-val').textContent = `${Math.round(lo.wear * 100)}%`;

    this._syncSprayUI();
    this._syncFXUI();
    this._syncCamButtons();
  }

  _syncSprayUI() {
    for (const b of this.el.querySelectorAll('[data-tool]')) {
      b.classList.toggle('is-active', b.dataset.tool === this.sprayTool.tool);
    }
    for (const b of this.el.querySelectorAll('[data-stencil]')) {
      b.classList.toggle('is-active', b.dataset.stencil === this.sprayTool.stencil);
    }
    this.el.querySelector('#gg-stencil-field').style.opacity = this.sprayTool.tool === 'stencil' ? '1' : '0.55';
  }

  _syncFXUI() {
    const lo = this.loadout;
    for (const b of this.el.querySelectorAll('[data-rim]')) {
      b.classList.toggle('is-active', b.dataset.rim === lo.rimStyle);
    }
    for (const b of this.el.querySelectorAll('[data-boost]')) {
      b.classList.toggle('is-active', !lo.customBoostColor && b.dataset.boost === lo.boostThemeId);
    }
    this.el.querySelector('#gg-rim-col').value = lo.rimColor;
    this.el.querySelector('#gg-cal-col').value = lo.caliperColor;
    this.el.querySelector('#gg-acc-col').value = lo.accentColor;
    if (lo.customBoostColor) this.el.querySelector('#gg-boost-custom').value = lo.customBoostColor;
  }

  _syncCamButtons() {
    for (const b of this.el.querySelectorAll('[data-cam]')) {
      b.classList.toggle('is-on', b.dataset.cam === this._activeCamPreset);
    }
  }

  _syncStageButtons() {
    const spin = this.el.querySelector('#gg-spin-btn');
    spin.textContent = `TURNTABLE: ${this.spinEnabled ? 'ON' : 'OFF'}`;
    spin.classList.toggle('is-on', this.spinEnabled);
    const boost = this.el.querySelector('#gg-boost-test');
    boost.textContent = this.testBoost ? 'STOP BOOST' : 'TEST BOOST';
    boost.classList.toggle('is-on', this.testBoost);
  }

  _syncPresetButtons() {
    for (const b of this.el.querySelectorAll('.gg-preset-load')) {
      const slot = Number(b.dataset.slot);
      const p = this.save.getPreset(slot);
      b.textContent = p ? `P${slot + 1}: ${getCarMeta(p.carId).name.slice(0, 5)}` : `P${slot + 1}: EMPTY`;
      b.classList.toggle('is-on', Boolean(p));
    }
  }

  dispose() {
    clearTimeout(this._spraySaveTimer);
    this.close();
    this.sprayTool.dispose();
    const geos = new Set();
    const mats = new Set();
    this.group.traverse((o) => {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) mats.add(o.material);
    });
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
    this._domeTex?.dispose();
    this.group.removeFromParent();
    this.el.remove();
  }
}
