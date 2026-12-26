import { getCarMeta } from '../graphics/cars/CarRegistry.js';

const LOGO_SVG = `
  <svg class="tb-ld-logo" viewBox="0 0 36 36" fill="none" aria-hidden="true">
    <path d="M4 8H16L24 18L16 28H4L12 18L4 8Z" fill="currentColor"></path>
    <path d="M18 8H25L33 18L25 28H18L26 18L18 8Z" fill="#F8FAFC"></path>
  </svg>
`;

const HERO_LOGO_SVG = `
  <svg class="tb-splash-logo" viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <path d="M8 14H28L42 32L28 50H8L22 32L8 14Z" fill="currentColor"></path>
    <path d="M32 14H44L58 32L44 50H32L46 32L32 14Z" fill="#F8FAFC"></path>
  </svg>
`;

const HEADPHONES_SVG = `
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 0 0-9 9v7c0 1.66 1.34 3 3 3h3v-8H5v-2c0-3.87 3.13-7 7-7s7 3.13 7 7v2h-4v8h3c1.66 0 3-1.34 3-3v-7a9 9 0 0 0-9-9z"/></svg>
`;

const BOLT_SVG = `
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 21h-1l1-7H7.5c-.58 0-.57-.32-.38-.66.19-.34.05-.08.07-.12C8.48 10.94 10.42 7.54 13 3h1l-1 7h3.5c.49 0 .56.33.47.51l-.07.15C12.96 17.55 11 21 11 21z"/></svg>
`;

const PRO_TIPS = Object.freeze([
  'Click the arena to lock Mouse POV for smooth 360° camera control — press V anytime to recenter behind your car.',
  'Press Space twice while airborne to unleash a directional dodge flip for high-speed power shots.',
  'Feather Shift while powersliding (Ctrl/X) around corner boost pads to keep momentum out of defense.',
  'Small floor pads respawn every 4s and grant +12 boost — stay topped up between plays instead of leaving net.',
  'In Online Party lobbies, share your 6-letter code or invite link so friends drop straight into your match.',
]);

/**
 * Smoothly interpolated Startup Splash Controller (matches turboball_startup_splash.html).
 * Adopts the instant `#tb-startup-splash` DOM embedded in `index.html` so players see
 * the obsidian brushed-metal splash on frame 0 before Rapier WASM finishes downloading.
 */
export class StartupSplashController {
  constructor() {
    this.el = document.getElementById('tb-startup-splash') ?? this._mountFallback();
    this.fillEl = this.el.querySelector('#tb-splash-fill');
    this.pctEl = this.el.querySelector('#tb-splash-pct');
    this.statusEl = this.el.querySelector('#tb-splash-status');

    this._target = 8;
    this._display = 4;
    this._raf = null;
    this._done = false;
    this._shownAt = performance.now();
    this._animate = this._animate.bind(this);
    this._animate();
  }

  _mountFallback() {
    const el = document.createElement('div');
    el.id = 'tb-startup-splash';
    el.className = 'tb-splash obsidian-bg brushed-metal';
    el.innerHTML = `
      <div class="tb-splash-bg">
        <img src="/assets/ui/mode_arsenal.png" alt="" />
        <div class="tb-splash-vignette"></div>
      </div>
      <div class="tb-splash-spacer" aria-hidden="true"></div>
      <section class="tb-splash-center" aria-label="TURBOBALL Brand Splash">
        ${HERO_LOGO_SVG}
        <h1 class="tb-splash-title">TURBOBALL</h1>
        <p class="tb-splash-sub">GLACIAL DOME EDITION // WEBGL ENGINE</p>
      </section>
      <footer class="tb-splash-foot">
        <span class="tb-splash-meta">BUILD 1.4 • THREE.JS WEBGL2</span>
        <div class="tb-splash-loader">
          <div class="tb-splash-track">
            <div class="tb-splash-fill" id="tb-splash-fill" style="width:4%">
              <span class="tb-leading-edge" aria-hidden="true"></span>
            </div>
          </div>
          <div class="tb-splash-caption">
            <span id="tb-splash-status">INITIALIZING WEBGL ENGINE...</span>
            <strong id="tb-splash-pct">4%</strong>
          </div>
        </div>
        <span class="tb-splash-audio">${HEADPHONES_SVG}<span>BEST EXPERIENCED WITH AUDIO ON</span></span>
      </footer>
    `;
    document.body.appendChild(el);
    return el;
  }

  setProgress(percent, label = null) {
    if (this._done) return;
    this._target = Math.max(this._target, Math.min(100, percent));
    if (label && this.statusEl) this.statusEl.textContent = label;
  }

  _animate() {
    if (this._done) return;
    const diff = this._target - this._display;
    this._display += diff * (diff > 20 ? 0.14 : 0.1);
    if (Math.abs(diff) < 0.25) this._display = this._target;
    const rounded = Math.round(this._display);
    if (this.fillEl) this.fillEl.style.width = `${this._display.toFixed(2)}%`;
    if (this.pctEl) this.pctEl.textContent = `${rounded}%`;
    this._raf = requestAnimationFrame(this._animate);
  }

  async finish() {
    if (this._done) return;
    this.setProgress(100, 'GLACIAL DOME READY');
    const minVisibleMs = 680;
    const wait = Math.max(240, minVisibleMs - (performance.now() - this._shownAt));
    await new Promise((r) => setTimeout(r, wait));

    this._display = 100;
    if (this.fillEl) this.fillEl.style.width = '100%';
    if (this.pctEl) this.pctEl.textContent = '100%';
    this._done = true;
    if (this._raf) {
      cancelAnimationFrame(this._raf);
      this._raf = null;
    }
    this.el.classList.add('is-hidden');
    setTimeout(() => this.el?.remove(), 480);
  }

  dispose() {
    this._done = true;
    if (this._raf) cancelAnimationFrame(this._raf);
    this.el?.remove();
  }
}

/**
 * Dynamic Match Loading Screen (exact match to turboball_match_loading.html).
 * Provides a smooth buffer between Main Menu / Party Lobby and live 3D arena kickoff.
 */
export class MatchLoadingScreen {
  constructor(rootEl) {
    this.root = rootEl;
    this._target = 0;
    this._display = 0;
    this._raf = null;
    this._visible = false;
    this._shownAt = 0;
    this._tipIdx = Math.floor(Math.random() * PRO_TIPS.length);
    this._buildDOM();
    this._animate = this._animate.bind(this);
  }

  _buildDOM() {
    this.el = document.createElement('div');
    this.el.className = 'tb-match-load';
    this.el.setAttribute('aria-hidden', 'true');
    this.el.innerHTML = `
      <div class="tb-ml-bg">
        <img src="/assets/ui/mode_2v2.png" alt="" />
        <div class="tb-ml-vtop"></div>
        <div class="tb-ml-vbot"></div>
      </div>

      <!-- 1. Top Broadcast Header Strip -->
      <header class="tb-ml-head">
        <div class="tb-brand">
          ${LOGO_SVG}
          <span class="tb-wordmark">TURBOBALL</span>
        </div>
        <div class="tb-ml-mode-pill smoked-carbon">
          <span class="tb-ml-pip" aria-hidden="true"></span>
          <span id="tb-ml-mode-label">2V2 DOUBLES // PRO BOTS • 3:00</span>
        </div>
      </header>

      <!-- 2. Lower Broadcast Row: Arena Block + Matchup Strip -->
      <div class="tb-ml-bottom">
        <div class="tb-ml-row">
          <section class="tb-ml-arena" aria-label="Arena Information">
            <div class="tb-ml-kicker">
              <span class="tb-ml-bar" aria-hidden="true"></span>
              <span>NOW ENTERING ARENA</span>
            </div>
            <h1 class="tb-ml-title">GLACIAL DOME</h1>
            <div class="tb-ml-specs">
              <span>SURFACE: CRACKED ICE</span>
              <span class="tb-vsep"></span>
              <span class="is-cyan">TEMP: -14°C</span>
              <span class="tb-vsep"></span>
              <span>CAPACITY: 48,000</span>
            </div>
          </section>

          <section class="tb-ml-matchup smoked-carbon chamfer-tr" aria-label="Team Matchup Preview">
            <div class="tb-ml-team is-blue">
              <div class="tb-ml-team-head"><i class="tb-ml-sq is-blue"></i><span>BLUE TEAM</span></div>
              <div class="tb-ml-roster" id="tb-ml-blue"></div>
            </div>

            <div class="tb-ml-vs-wrap">
              <div class="tb-ml-vs"><span>VS</span></div>
            </div>

            <div class="tb-ml-team is-orange">
              <div class="tb-ml-team-head"><i class="tb-ml-sq is-orange"></i><span>ORANGE TEAM</span></div>
              <div class="tb-ml-roster" id="tb-ml-orange"></div>
            </div>
          </section>
        </div>

        <!-- 3. Bottom Full-Width Kinetic Progress Footer -->
        <footer class="tb-ml-footer" aria-label="Arena Loading Progress">
          <div class="tb-ml-foot-meta">
            <div class="tb-ml-tip">
              <span class="tb-ml-bolt">${BOLT_SVG}</span>
              <p><strong>PRO TIP //</strong> <span id="tb-ml-tip-text"></span></p>
            </div>
            <div class="tb-ml-readout">
              <span id="tb-ml-status">LOADING ARENA SHADERS...</span>
              <strong id="tb-ml-pct">0%</strong>
            </div>
          </div>

          <div class="tb-ml-track">
            <div class="tb-ml-fill" id="tb-ml-fill" style="width:0%">
              <span class="tb-leading-spark" aria-hidden="true"></span>
            </div>
          </div>
        </footer>
      </div>
    `;

    this._modeEl = this.el.querySelector('#tb-ml-mode-label');
    this._blueEl = this.el.querySelector('#tb-ml-blue');
    this._orangeEl = this.el.querySelector('#tb-ml-orange');
    this._tipEl = this.el.querySelector('#tb-ml-tip-text');
    this._statusEl = this.el.querySelector('#tb-ml-status');
    this._pctEl = this.el.querySelector('#tb-ml-pct');
    this._fillEl = this.el.querySelector('#tb-ml-fill');
    this.root.appendChild(this.el);
  }

  show({ modeLabel = '2V2 DOUBLES', blue = [], orange = [], status = 'PREPARING ARENA...' } = {}) {
    this._visible = true;
    this._shownAt = performance.now();
    this._target = 12;
    this._display = 6;
    if (this._modeEl) this._modeEl.textContent = modeLabel;
    if (this._statusEl) this._statusEl.textContent = status;
    this._tipIdx = (this._tipIdx + 1) % PRO_TIPS.length;
    if (this._tipEl) this._tipEl.textContent = PRO_TIPS[this._tipIdx];

    const renderTeam = (el, rows) => {
      if (!el) return;
      if (!rows.length) {
        el.innerHTML = '<span class="is-muted">OPEN SLOT</span>';
        return;
      }
      el.innerHTML = rows
        .map((r, i) => {
          const prefix = r.isBot ? '[BOT] ' : '';
          const carName = r.carId ? getCarMeta(r.carId).name : 'RIG';
          return `<span class="${i === 0 ? 'is-lead' : 'is-muted'}">${prefix}${r.name} (${carName})</span>`;
        })
        .join('');
    };
    renderTeam(this._blueEl, blue);
    renderTeam(this._orangeEl, orange);

    this.el.classList.add('is-open');
    this.el.setAttribute('aria-hidden', 'false');
    if (this._raf) cancelAnimationFrame(this._raf);
    this._animate();
  }

  setProgress(percent, status = null) {
    if (!this._visible) return;
    this._target = Math.max(this._target, Math.min(100, percent));
    if (status && this._statusEl) this._statusEl.textContent = status;
  }

  _animate() {
    if (!this._visible) return;
    const diff = this._target - this._display;
    this._display += diff * (diff > 22 ? 0.16 : 0.11);
    if (Math.abs(diff) < 0.25) this._display = this._target;
    if (this._fillEl) this._fillEl.style.width = `${this._display.toFixed(2)}%`;
    if (this._pctEl) this._pctEl.textContent = `${Math.round(this._display)}%`;
    this._raf = requestAnimationFrame(this._animate);
  }

  async hide({ minDurationMs = 620 } = {}) {
    if (!this._visible) return;
    this.setProgress(100, 'ENTERING GLACIAL DOME...');
    const remaining = Math.max(200, minDurationMs - (performance.now() - this._shownAt));
    await new Promise((r) => setTimeout(r, remaining));

    this._display = 100;
    if (this._fillEl) this._fillEl.style.width = '100%';
    if (this._pctEl) this._pctEl.textContent = '100%';
    this._visible = false;
    if (this._raf) {
      cancelAnimationFrame(this._raf);
      this._raf = null;
    }
    this.el.classList.remove('is-open');
    this.el.setAttribute('aria-hidden', 'true');
  }

  dispose() {
    this._visible = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    this.el?.remove();
  }
}
