import { ACCENT_PRESETS } from '../utils/SaveManager.js';
import { getCarMeta } from '../graphics/cars/CarRegistry.js';

const ICONS = {
  volOn: '<svg viewBox="0 0 24 24"><path d="M3 10v4h4l5 5V5L7 10H3zm13.5 2c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>',
  volOff: '<svg viewBox="0 0 24 24"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><path d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.61l-1.92-3.32a.5.5 0 0 0-.59-.22l-2.39.96a7.1 7.1 0 0 0-1.62-.94l-.36-2.54a.5.5 0 0 0-.48-.41h-3.84a.5.5 0 0 0-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.5.5 0 0 0-.59.22L2.74 8.87a.5.5 0 0 0 .12.61l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.5.5 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.5.5 0 0 0-.12-.61l-2.01-1.58zM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2z"/></svg>',
  pad: '<svg viewBox="0 0 24 24"><path d="M21 6H3c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-10 7H8v3H6v-3H3v-2h3V8h2v3h3v2zm4.5 2a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm4-3a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z"/></svg>',
};

const fmtDur = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/**
 * VALORANT × ROCKET LEAGUE Tactical Esports Client UI:
 * - Wide-open center viewport framing the live 3D car on the ice arena
 * - Left editorial vertical navigation rail (no box borders, upright condensed typography)
 * - Right sharp editorial mode cards + double-framed #FF4655 PLAY MATCH button with slide-wipe hover
 * - Preserves every existing callback, draft state, Mode Select configurator, drawer, Pause, and Summary
 */
export class MenuSystem {
  constructor(rootEl, saveManager, callbacks = {}) {
    this.root = rootEl;
    this.save = saveManager;
    this.cb = {
      onLaunchMatch: callbacks.onLaunchMatch ?? (() => {}),
      onLaunchFreeplay: callbacks.onLaunchFreeplay ?? (() => {}),
      onOpenGarage: callbacks.onOpenGarage ?? (() => {}),
      onOpenMultiplayer: callbacks.onOpenMultiplayer ?? (() => {}),
      onAccentChange: callbacks.onAccentChange ?? (() => {}),
      onTeamChange: callbacks.onTeamChange ?? (() => {}),
      onSettingsChange: callbacks.onSettingsChange ?? (() => {}),
      onResume: callbacks.onResume ?? (() => {}),
      onRestart: callbacks.onRestart ?? (() => {}),
      onMainMenu: callbacks.onMainMenu ?? (() => {}),
      onReturnToParty: callbacks.onReturnToParty ?? (() => {}),
      onCycleQuality: callbacks.onCycleQuality ?? (() => {}),
    };
    this._endIsMultiplayer = false;
    this._endHasParty = false;

    const s = saveManager.settings;
    this.draft = {
      mode: s.lastMode ?? '2v2',
      difficulty: s.lastDifficulty ?? 'pro',
      durationSeconds: s.lastDuration ?? 180,
      team: s.preferredTeam ?? 'blue',
      accentId: s.accentId ?? 'ice-cyan',
    };

    this._buildMainMenu();
    this._buildModeSelect();
    this._buildModalDrawer();
    this._buildPauseMenu();
    this._buildEndScreen();
    this.syncSettingsUI();
    this.refreshCareerStats();
    this.refreshActiveChassis();
  }

  _buildMainMenu() {
    this.menuEl = document.createElement('div');
    this.menuEl.className = 'tb-overlay tb-menu-overlay';
    this.menuEl.innerHTML = `
      <div class="vl-scrim-left"></div>
      <div class="vl-scrim-right"></div>
      <div class="vl-scrim-bottom"></div>

      <!-- TOP MINIMAL CLIENT HEADER (52px) -->
      <header class="vl-header">
        <div class="vl-brand">
          <span class="vl-pip" aria-hidden="true"></span>
          <span class="vl-logo">TURBOBALL</span>
        </div>

        <div class="vl-header-right">
          <div class="vl-player-readout" id="st-hdr-readout">
            <strong id="st-player-name">${this.save.settings.playerName || 'ADITYA'}</strong>
            <span class="vl-slash">//</span>
            <span class="vl-meta" id="st-hdr-lvl">LVL 1</span>
            <span class="vl-dot">•</span>
            <span class="vl-meta" id="st-hdr-wins">0 WINS</span>
          </div>
          <div class="vl-hdr-actions">
            <button type="button" class="vl-icon-btn" id="st-btn-mute" title="Toggle Audio">${ICONS.volOn}</button>
            <button type="button" class="vl-icon-btn" id="st-qa-controls" title="Controls">${ICONS.pad}</button>
            <button type="button" class="vl-icon-btn" id="st-btn-settings" title="Settings">${ICONS.gear}</button>
          </div>
        </div>
      </header>

      <!-- MAIN OPEN-CENTER LOBBY -->
      <main class="vl-main">
        <!-- LEFT EDITORIAL NAVIGATION STACK (VALORANT LOBBY STYLE) -->
        <nav class="vl-left-rail" aria-label="Primary Navigation">
          <button type="button" class="vl-nav-item is-primary" id="vl-nav-play">
            <span class="vl-nav-bar" aria-hidden="true"></span>
            <span class="vl-nav-text">PLAY</span>
          </button>
          <button type="button" class="vl-nav-item" id="st-dock-arsenal">
            <span class="vl-nav-bar" aria-hidden="true"></span>
            <span class="vl-nav-text">ARSENAL<sup class="vl-sup">08</sup></span>
          </button>
          <button type="button" class="vl-nav-item" id="st-dock-garage">
            <span class="vl-nav-bar" aria-hidden="true"></span>
            <span class="vl-nav-text">GARAGE</span>
          </button>
          <button type="button" class="vl-nav-item" id="st-dock-spray">
            <span class="vl-nav-bar" aria-hidden="true"></span>
            <span class="vl-nav-text">SPRAY STUDIO</span>
          </button>
          <button type="button" class="vl-nav-item" id="st-dock-board">
            <span class="vl-nav-bar" aria-hidden="true"></span>
            <span class="vl-nav-text">CAREER</span>
          </button>
          <div class="vl-rail-gap" aria-hidden="true"></div>
          <button type="button" class="vl-nav-item is-muted" id="st-dock-modes">
            <span class="vl-nav-bar" aria-hidden="true"></span>
            <span class="vl-nav-text">BOT SETUP</span>
          </button>
          <button type="button" class="vl-nav-item is-muted" id="vl-nav-settings">
            <span class="vl-nav-bar" aria-hidden="true"></span>
            <span class="vl-nav-text">SETTINGS</span>
          </button>
        </nav>

        <!-- BOTTOM-LEFT EQUIPPED CHASSIS PLATE -->
        <div class="vl-chassis-plate">
          <div class="vl-kicker">ACTIVE CHASSIS</div>
          <h1 class="vl-chassis-name" id="st-car-name">TERMINATOR</h1>
          <div class="vl-chassis-rule"></div>
          <div class="vl-chassis-sub" id="st-car-class">ARMORED MUSCLE • CUSTOM BUILD</div>
        </div>

        <!-- RIGHT EDITORIAL MODE SELECTOR & DOUBLE-FRAMED PLAY CTA -->
        <aside class="vl-right-panel" aria-label="Game Modes">
          <div class="vl-panel-head">
            <span>SELECT QUEUE</span>
            <span class="vl-panel-line"></span>
          </div>

          <div class="vl-mode-list">
            <button type="button" class="vl-mode-card" data-menu-mode="2v2">
              <img class="vl-mode-bg" src="/assets/ui/mode_2v2.png" alt="2v2 Doubles" />
              <div class="vl-mode-grad"></div>
              <div class="vl-mode-copy">
                <h2>2V2 DOUBLES</h2>
                <span id="st-2v2-sub">PRO BOTS • 3:00</span>
              </div>
            </button>

            <button type="button" class="vl-mode-card" data-menu-mode="1v1">
              <img class="vl-mode-bg" src="/assets/ui/mode_1v1.png" alt="1v1 Duel" />
              <div class="vl-mode-grad"></div>
              <div class="vl-mode-copy">
                <h3>1V1 DUEL</h3>
                <span>HEAD TO HEAD • 3:00</span>
              </div>
            </button>

            <button type="button" class="vl-mode-card" data-menu-mode="freeplay">
              <img class="vl-mode-bg" src="/assets/ui/mode_freeplay.png" alt="Freeplay" />
              <div class="vl-mode-grad"></div>
              <div class="vl-mode-copy">
                <h3>FREEPLAY</h3>
                <span>OPEN PITCH • INFINITE BOOST</span>
              </div>
            </button>

            <button type="button" class="vl-mode-card is-online" id="st-mp-btn">
              <div class="vl-mode-grad"></div>
              <div class="vl-mode-copy">
                <h3>ONLINE / PARTY</h3>
                <span>MATCHMAKING &amp; FRIEND LOBBIES</span>
              </div>
              <span class="vl-online-tag" aria-hidden="true">LIVE</span>
            </button>
          </div>

          <!-- SIGNATURE DOUBLE-FRAMED VALORANT PLAY BUTTON -->
          <div class="vl-cta-frame">
            <button type="button" class="vl-play-btn" id="st-play-btn">
              <span>PLAY MATCH</span>
            </button>
          </div>
        </aside>
      </main>

      <!-- CONSOLE PROMPT FOOTER STRIP (36px) -->
      <footer class="vl-footer-strip" aria-label="Shortcuts">
        <span><kbd>ENTER</kbd> LAUNCH MATCH</span>
        <span class="vl-f-dot">•</span>
        <span><kbd>TAB</kbd> SCOREBOARD</span>
        <span class="vl-f-dot">•</span>
        <span><kbd>V</kbd> BALL CAM</span>
        <span class="vl-f-dot">•</span>
        <span><kbd>ESC</kbd> MENU</span>
      </footer>
    `;

    // Mode cards click -> select (double click launches!)
    for (const tile of this.menuEl.querySelectorAll('[data-menu-mode]')) {
      tile.addEventListener('click', () => {
        const mode = tile.dataset.menuMode;
        if (this.draft.mode === mode) {
          this._launchDraft();
          return;
        }
        this.draft.mode = mode;
        this.save.updateSettings({ lastMode: mode });
        this._syncModeSelection();
      });
    }

    this.menuEl.querySelector('#vl-nav-play').addEventListener('click', () => this._launchDraft());
    this.menuEl.querySelector('#st-play-btn').addEventListener('click', () => this._launchDraft());
    this.menuEl.querySelector('#st-mp-btn').addEventListener('click', () => this.cb.onOpenMultiplayer('online'));
    this.menuEl.querySelector('#st-dock-arsenal').addEventListener('click', () => this.cb.onOpenGarage('chassis'));
    this.menuEl.querySelector('#st-dock-garage').addEventListener('click', () => this.cb.onOpenGarage('paint'));
    this.menuEl.querySelector('#st-dock-spray').addEventListener('click', () => this.cb.onOpenGarage('spray'));
    this.menuEl.querySelector('#st-dock-modes').addEventListener('click', () => this.openModeSelect(true));
    this.menuEl.querySelector('#st-dock-board').addEventListener('click', () => this.showPanel('career'));
    this.menuEl.querySelector('#vl-nav-settings').addEventListener('click', () => this.showPanel('settings'));

    this.menuEl.querySelector('#st-btn-mute').addEventListener('click', () => {
      const muted = !this.save.settings.muted;
      this.save.updateSettings({ muted });
      this.cb.onSettingsChange({ muted });
      this.syncSettingsUI();
    });
    this.menuEl.querySelector('#st-btn-settings').addEventListener('click', () => this.showPanel('settings'));
    this.menuEl.querySelector('#st-qa-controls').addEventListener('click', () => this.showPanel('controls'));

    this.root.appendChild(this.menuEl);
  }

  _buildModeSelect() {
    this.modeSelEl = document.createElement('div');
    this.modeSelEl.className = 'vl-modesel';
    this.modeSelEl.innerHTML = `
      <header class="vl-modesel-nav">
        <button type="button" class="is-active" data-ms-nav="home">HOME</button>
        <button type="button" data-ms-nav="online">MULTIPLAYER</button>
        <button type="button" data-ms-nav="arsenal">ARSENAL</button>
        <button type="button" data-ms-nav="garage">GARAGE</button>
        <button type="button" data-ms-nav="spray">SPRAY STUDIO</button>
        <button type="button" data-ms-nav="settings">SETTINGS</button>
      </header>

      <main class="vl-ms-panels">
        <button type="button" class="vl-ms-panel" data-ms-panel="1v1">
          <img src="/assets/ui/mode_1v1.png" alt="1v1 Duel" />
          <div class="vl-ms-panel-grad"></div>
          <div class="vl-ms-footer">
            <h3>1V1 DUEL</h3>
            <p id="st-ms-1v1-sub">HEAD TO HEAD • PRO AI</p>
          </div>
        </button>

        <button type="button" class="vl-ms-panel" data-ms-panel="2v2">
          <img src="/assets/ui/mode_2v2.png" alt="2v2 Doubles" />
          <div class="vl-ms-panel-grad"></div>
          <div class="vl-ms-footer">
            <h3>2V2 DOUBLES</h3>
            <p>TEAM AERIAL CLASH</p>
          </div>
        </button>

        <button type="button" class="vl-ms-panel" data-ms-panel="freeplay">
          <img src="/assets/ui/mode_freeplay.png" alt="Freeplay" />
          <div class="vl-ms-panel-grad"></div>
          <div class="vl-ms-footer">
            <h3>FREEPLAY</h3>
            <p>SOLO DRIFT &amp; DRILLS</p>
          </div>
        </button>

        <button type="button" class="vl-ms-panel" data-ms-panel="arsenal">
          <img src="/assets/ui/mode_arsenal.png" alt="Arsenal &amp; Garage" />
          <div class="vl-ms-panel-grad"></div>
          <div class="vl-ms-footer">
            <h3>ARSENAL &amp; GARAGE</h3>
            <p>8 CUSTOM CHASSIS</p>
          </div>
        </button>
      </main>

      <footer class="vl-ms-config">
        <div class="vl-cfg-groups">
          <div class="vl-cfg-group" id="st-ms-diff-grp">
            <span class="vl-cfg-label">BOTS</span>
            <button type="button" class="vl-chip" data-ms-diff="rookie">ROOKIE</button>
            <button type="button" class="vl-chip" data-ms-diff="pro">PRO</button>
            <button type="button" class="vl-chip" data-ms-diff="allstar">ALL-STAR</button>
          </div>

          <div class="vl-cfg-group" id="st-ms-dur-grp">
            <span class="vl-cfg-label">TIME</span>
            <button type="button" class="vl-chip" data-ms-dur="120">2:00</button>
            <button type="button" class="vl-chip" data-ms-dur="180">3:00</button>
            <button type="button" class="vl-chip" data-ms-dur="300">5:00</button>
          </div>

          <div class="vl-cfg-group">
            <span class="vl-cfg-label">TEAM</span>
            <button type="button" class="vl-chip is-blue" data-ms-team="blue">BLUE</button>
            <button type="button" class="vl-chip is-orange" data-ms-team="orange">ORANGE</button>
          </div>
        </div>

        <div class="vl-cta-frame is-compact">
          <button type="button" class="vl-play-btn" id="st-ms-launch">
            <span>LAUNCH MATCH</span>
          </button>
        </div>
      </footer>
    `;

    for (const btn of this.modeSelEl.querySelectorAll('[data-ms-nav]')) {
      btn.addEventListener('click', () => {
        const dest = btn.dataset.msNav;
        this.openModeSelect(false);
        if (dest === 'online') this.cb.onOpenMultiplayer('online');
        else if (dest === 'arsenal') this.cb.onOpenGarage('chassis');
        else if (dest === 'garage') this.cb.onOpenGarage('paint');
        else if (dest === 'spray') this.cb.onOpenGarage('spray');
        else if (dest === 'settings') this.showPanel('settings');
      });
    }

    for (const p of this.modeSelEl.querySelectorAll('[data-ms-panel]')) {
      p.addEventListener('click', () => {
        const id = p.dataset.msPanel;
        if (id === 'arsenal') {
          this.openModeSelect(false);
          this.cb.onOpenGarage('chassis');
          return;
        }
        this.draft.mode = id;
        this.save.updateSettings({ lastMode: id });
        this._syncModeSelection();
      });
    }

    for (const b of this.modeSelEl.querySelectorAll('[data-ms-diff]')) {
      b.addEventListener('click', () => {
        this.draft.difficulty = b.dataset.msDiff;
        this.save.updateSettings({ lastDifficulty: this.draft.difficulty });
        this._syncModeSelection();
      });
    }
    for (const b of this.modeSelEl.querySelectorAll('[data-ms-dur]')) {
      b.addEventListener('click', () => {
        this.draft.durationSeconds = Number(b.dataset.msDur);
        this.save.updateSettings({ lastDuration: this.draft.durationSeconds });
        this._syncModeSelection();
      });
    }
    for (const b of this.modeSelEl.querySelectorAll('[data-ms-team]')) {
      b.addEventListener('click', () => {
        this.draft.team = b.dataset.msTeam;
        this.save.updateSettings({ preferredTeam: this.draft.team });
        this.cb.onTeamChange(this.draft.team);
        this._syncModeSelection();
      });
    }
    this.modeSelEl.querySelector('#st-ms-launch').addEventListener('click', () => {
      this.openModeSelect(false);
      this._launchDraft();
    });

    this.root.appendChild(this.modeSelEl);
  }

  _buildModalDrawer() {
    this.modalEl = document.createElement('div');
    this.modalEl.className = 'vl-modal-backdrop';
    this.modalEl.innerHTML = `
      <div class="vl-drawer-card">
        <div class="vl-drawer-head">
          <h3 id="st-modal-title">SETTINGS</h3>
          <button type="button" class="vl-icon-btn" id="st-modal-close" title="Close">✕</button>
        </div>

        <div data-modal-pane="settings">
          <div class="tb-field">
            <div class="tb-label">GRAPHICS QUALITY</div>
            <div class="tb-seg" data-seg="quality">
              <button type="button" data-val="low">LOW</button>
              <button type="button" data-val="medium">MEDIUM</button>
              <button type="button" data-val="high">HIGH</button>
            </div>
          </div>
          <div class="tb-field">
            <div class="tb-label">CAR ACCENT &amp; BOOST THEME</div>
            <div class="tb-swatches" id="tb-swatches"></div>
          </div>
          <div class="tb-field">
            <div class="tb-label">MASTER VOLUME <b id="tb-vol-read">75%</b></div>
            <input type="range" id="tb-vol-slider" min="0" max="100" step="1" class="tb-slider" />
          </div>
          <div class="tb-field tb-row-check">
            <label><input type="checkbox" id="tb-mute-check" /> Mute Audio</label>
          </div>
          <div class="tb-field">
            <div class="tb-label">CAMERA FOV <b id="tb-fov-read">62°</b></div>
            <input type="range" id="tb-fov-slider" min="52" max="78" step="1" class="tb-slider" />
          </div>
          <div class="tb-field tb-row-check">
            <label><input type="checkbox" id="tb-ballcam-style" /> Ball Cam Toggle Mode (uncheck = hold V)</label>
          </div>
          <div class="tb-field tb-row-check">
            <label><input type="checkbox" id="tb-telemetry-check" /> Show Debug Telemetry (FPS / Draws • F3)</label>
          </div>
        </div>

        <div data-modal-pane="career" style="display:none">
          <div class="tb-stat-grid" id="tb-career-grid"></div>
        </div>

        <div data-modal-pane="controls" style="display:none">
          <div class="tb-key-list">
            <div><kbd>W A S D</kbd><span>Drive &amp; Steer / Air Pitch &amp; Yaw</span></div>
            <div><kbd>Shift</kbd><span>Boost (Supersonic ≥ 140 km/h)</span></div>
            <div><kbd>Space</kbd><span>Jump (2nd press airborne = Dodge Flip)</span></div>
            <div><kbd>Ctrl / X</kbd><span>Powerslide / Drift</span></div>
            <div><kbd>Q / Z</kbd><span>Air Roll Left / Right</span></div>
            <div><kbd>V</kbd><span>Ball Cam / Car Cam</span></div>
            <div><kbd>C</kbd><span>Cycle Camera (Chase / Overview / Orbit)</span></div>
            <div><kbd>Mouse</kbd><span>Drag to Orbit • Wheel to Zoom</span></div>
            <div><kbd>Tab</kbd><span>Hold for Live Scoreboard</span></div>
            <div><kbd>Esc</kbd><span>Pause Menu</span></div>
            <div><kbd>P / M / F3</kbd><span>Quality / Mute / Debug Telemetry</span></div>
            <div><kbd>R / F / G</kbd><span>Freeplay: Reset / Pass / Set at Goal</span></div>
          </div>
        </div>
      </div>
    `;

    const swatchWrap = this.modalEl.querySelector('#tb-swatches');
    for (const preset of ACCENT_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tb-swatch';
      btn.title = preset.label;
      btn.dataset.val = preset.id;
      btn.style.setProperty('--sw', preset.hex);
      btn.addEventListener('click', () => {
        this.draft.accentId = preset.id;
        this.save.updateSettings({ accentId: preset.id });
        this._syncSwatches();
        this.cb.onAccentChange(preset);
      });
      swatchWrap.appendChild(btn);
    }

    this._wireSeg('quality', (v) => {
      this.save.updateSettings({ quality: v });
      this.cb.onSettingsChange({ quality: v });
    });
    this.modalEl.querySelector('#tb-vol-slider').addEventListener('input', (e) => {
      const volume = Number(e.target.value) / 100;
      this.modalEl.querySelector('#tb-vol-read').textContent = `${e.target.value}%`;
      this.save.updateSettings({ volume });
      this.cb.onSettingsChange({ volume });
    });
    this.modalEl.querySelector('#tb-mute-check').addEventListener('change', (e) => {
      const muted = Boolean(e.target.checked);
      this.save.updateSettings({ muted });
      this.cb.onSettingsChange({ muted });
      this.syncSettingsUI();
    });
    this.modalEl.querySelector('#tb-fov-slider').addEventListener('input', (e) => {
      const cameraFov = Number(e.target.value);
      this.modalEl.querySelector('#tb-fov-read').textContent = `${cameraFov}°`;
      this.save.updateSettings({ cameraFov });
      this.cb.onSettingsChange({ cameraFov });
    });
    this.modalEl.querySelector('#tb-ballcam-style').addEventListener('change', (e) => {
      const ballCamToggle = Boolean(e.target.checked);
      this.save.updateSettings({ ballCamToggle });
      this.cb.onSettingsChange({ ballCamToggle });
    });
    this.modalEl.querySelector('#tb-telemetry-check').addEventListener('change', (e) => {
      const showTelemetry = Boolean(e.target.checked);
      this.save.updateSettings({ showTelemetry });
      this.cb.onSettingsChange({ showTelemetry });
    });
    this.modalEl.querySelector('#st-modal-close').addEventListener('click', () => this.modalEl.classList.remove('is-open'));
    this.modalEl.addEventListener('click', (e) => {
      if (e.target === this.modalEl) this.modalEl.classList.remove('is-open');
    });

    this.root.appendChild(this.modalEl);
  }

  _buildPauseMenu() {
    this.pauseEl = document.createElement('div');
    this.pauseEl.className = 'tb-overlay tb-pause-overlay';
    this.pauseEl.innerHTML = `
      <div class="tb-modal-card">
        <div class="tb-kicker">MATCH PAUSED</div>
        <h2 class="tb-heading">PAUSED</h2>
        <div class="tb-btn-stack">
          <div class="vl-cta-frame is-compact">
            <button type="button" class="vl-play-btn" id="tb-p-resume"><span>RESUME</span></button>
          </div>
          <button type="button" class="tb-sec" id="tb-p-restart">RESTART MATCH</button>
          <button type="button" class="tb-sec" id="tb-p-qual">QUALITY: HIGH</button>
          <button type="button" class="tb-sec" id="tb-p-mute">AUDIO: ON</button>
          <div class="tb-pause-fov">
            <span>FOV <b id="tb-p-fov-val">62°</b></span>
            <input type="range" id="tb-p-fov" min="52" max="78" step="1" class="tb-slider" />
          </div>
          <button type="button" class="tb-sec" id="tb-p-menu">MAIN MENU</button>
        </div>
        <div class="tb-mini-keys">
          <b>WASD</b> Drive • <b>Shift</b> Boost • <b>Space ×2</b> Flip • <b>Ctrl/X</b> Drift • <b>V</b> Ball Cam • <b>Tab</b> Scoreboard
        </div>
      </div>
    `;
    this.pauseEl.querySelector('#tb-p-resume').addEventListener('click', () => this.cb.onResume());
    this.pauseEl.querySelector('#tb-p-restart').addEventListener('click', () => this.cb.onRestart());
    this.pauseEl.querySelector('#tb-p-qual').addEventListener('click', () => this.cb.onCycleQuality());
    this.pauseEl.querySelector('#tb-p-mute').addEventListener('click', () => {
      const muted = !this.save.settings.muted;
      this.save.updateSettings({ muted });
      this.cb.onSettingsChange({ muted });
      this.syncSettingsUI();
    });
    this.pauseEl.querySelector('#tb-p-fov').addEventListener('input', (e) => {
      const cameraFov = Number(e.target.value);
      this.pauseEl.querySelector('#tb-p-fov-val').textContent = `${cameraFov}°`;
      this.save.updateSettings({ cameraFov });
      this.cb.onSettingsChange({ cameraFov });
      this.syncSettingsUI();
    });
    this.pauseEl.querySelector('#tb-p-menu').addEventListener('click', () => this.cb.onMainMenu());
    this.root.appendChild(this.pauseEl);
  }

  _buildEndScreen() {
    this.endEl = document.createElement('div');
    this.endEl.className = 'tb-overlay tb-end-overlay';
    this.endEl.innerHTML = `
      <div class="tb-summary-card">
        <div class="tb-kicker" id="tb-end-kicker">MATCH COMPLETE</div>
        <h2 class="tb-heading" id="tb-end-title">VICTORY</h2>
        <div class="tb-end-scores">
          <span class="end-b">BLUE <b id="tb-end-b">0</b></span>
          <span class="end-sep">—</span>
          <span class="end-o"><b id="tb-end-o">0</b> ORANGE</span>
        </div>
        <div class="tb-mvp" id="tb-end-mvp">MVP • PLAYER</div>
        <table class="tb-stats-table">
          <thead>
            <tr><th>PLAYER</th><th>TEAM</th><th>SCORE</th><th>G</th><th>A</th><th>SV</th><th>SH</th></tr>
          </thead>
          <tbody id="tb-end-rows"></tbody>
        </table>
        <div class="tb-end-btns">
          <div class="vl-cta-frame is-compact">
            <button type="button" class="vl-play-btn" id="tb-end-rematch"><span>REMATCH</span></button>
          </div>
          <div class="vl-cta-frame is-secondary is-compact">
            <button type="button" class="tb-sec" id="tb-end-menu">MAIN MENU</button>
          </div>
        </div>
      </div>
    `;
    this.endEl.querySelector('#tb-end-rematch').addEventListener('click', () => {
      if (this._endIsMultiplayer) {
        if (this._endHasParty) this.cb.onReturnToParty();
        else this.cb.onOpenMultiplayer('online');
      } else {
        this.cb.onRestart();
      }
    });
    this.endEl.querySelector('#tb-end-menu').addEventListener('click', () => this.cb.onMainMenu());
    this.root.appendChild(this.endEl);
  }

  openModeSelect(open = true) {
    this.modeSelEl.classList.toggle('is-open', Boolean(open));
    this._syncModeSelection();
  }

  showPanel(id) {
    if (id === 'play') {
      this.modalEl.classList.remove('is-open');
      return;
    }
    const titles = { settings: 'SETTINGS', career: 'CAREER STATS', controls: 'CONTROLS' };
    this.modalEl.querySelector('#st-modal-title').textContent = titles[id] ?? id.toUpperCase();
    for (const p of this.modalEl.querySelectorAll('[data-modal-pane]')) {
      p.style.display = p.dataset.modalPane === id ? 'block' : 'none';
    }
    if (id === 'career') this.refreshCareerStats();
    this.modalEl.classList.add('is-open');
  }

  refreshPlayerName() {
    const el = this.menuEl.querySelector('#st-player-name');
    if (el) el.textContent = this.save.settings.playerName || 'ADITYA';
  }

  refreshActiveChassis() {
    const meta = getCarMeta(this.save.selectedCarId);
    const nameEl = this.menuEl.querySelector('#st-car-name');
    const clsEl = this.menuEl.querySelector('#st-car-class');
    if (nameEl) nameEl.textContent = meta.name;
    if (clsEl) clsEl.textContent = `${meta.classLabel.toUpperCase()} • CUSTOM BUILD`;
  }

  refreshCareerStats() {
    const c = this.save.career;
    const winsEl = this.menuEl.querySelector('#st-hdr-wins');
    const lvlEl = this.menuEl.querySelector('#st-hdr-lvl');
    if (winsEl) winsEl.textContent = `${c.wins} ${c.wins === 1 ? 'WIN' : 'WINS'}`;
    if (lvlEl) lvlEl.textContent = `LVL ${this.save.getCareerLevel()}`;
    this.refreshPlayerName();

    const grid = this.modalEl.querySelector('#tb-career-grid');
    if (!grid) return;
    grid.innerHTML = [
      ['MATCHES', c.matchesPlayed],
      ['WINS', c.wins],
      ['WIN RATE', `${this.save.getWinRate()}%`],
      ['BEST STREAK', c.bestStreak ?? 0],
      ['GOALS', c.goals],
      ['SAVES', c.saves],
      ['SHOTS', c.shots],
      ['FASTEST SHOT', `${c.fastestGoalKmh} km/h`],
    ]
      .map(([k, v]) => `<div class="tb-stat-tile"><div class="tb-stat-v">${v}</div><div class="tb-stat-k">${k}</div></div>`)
      .join('');
    this.refreshActiveChassis();
  }

  syncSettingsUI() {
    const s = this.save.settings;
    this._setSegValue('quality', s.quality);
    this.modalEl.querySelector('#tb-vol-slider').value = String(Math.round(s.volume * 100));
    this.modalEl.querySelector('#tb-vol-read').textContent = `${Math.round(s.volume * 100)}%`;
    this.modalEl.querySelector('#tb-mute-check').checked = Boolean(s.muted);
    this.modalEl.querySelector('#tb-fov-slider').value = String(s.cameraFov);
    this.modalEl.querySelector('#tb-fov-read').textContent = `${s.cameraFov}°`;
    this.modalEl.querySelector('#tb-ballcam-style').checked = Boolean(s.ballCamToggle);
    this.modalEl.querySelector('#tb-telemetry-check').checked = Boolean(s.showTelemetry);

    const muteBtn = this.menuEl.querySelector('#st-btn-mute');
    if (muteBtn) {
      muteBtn.innerHTML = s.muted ? ICONS.volOff : ICONS.volOn;
      muteBtn.classList.toggle('is-active', Boolean(s.muted));
    }

    this.pauseEl.querySelector('#tb-p-qual').textContent = `QUALITY: ${String(s.quality).toUpperCase()}`;
    this.pauseEl.querySelector('#tb-p-mute').textContent = `AUDIO: ${s.muted ? 'OFF' : 'ON'}`;
    this.pauseEl.querySelector('#tb-p-fov').value = String(s.cameraFov);
    this.pauseEl.querySelector('#tb-p-fov-val').textContent = `${s.cameraFov}°`;
    this._syncSwatches();
    this._syncModeSelection();
  }

  showMatchSummary(summary, playerTeam, { isMultiplayer = false, hasParty = false } = {}) {
    this._endIsMultiplayer = Boolean(isMultiplayer);
    this._endHasParty = Boolean(hasParty);
    const rematchBtn = this.endEl.querySelector('#tb-end-rematch span');
    if (rematchBtn) {
      rematchBtn.textContent = isMultiplayer ? (hasParty ? 'PARTY LOBBY' : 'FIND NEW MATCH') : 'REMATCH';
    }
    const playerWon = summary.winner === playerTeam;
    const titleEl = this.endEl.querySelector('#tb-end-title');
    titleEl.textContent = playerWon
      ? summary.overtime ? 'OVERTIME VICTORY' : 'VICTORY'
      : 'DEFEAT';
    titleEl.dataset.winner = playerWon ? 'win' : 'loss';
    this.endEl.querySelector('#tb-end-kicker').textContent = summary.overtime
      ? 'GOLDEN GOAL FINISH'
      : `FASTEST GOAL • ${summary.fastestGoalKmh} KM/H`;
    this.endEl.querySelector('#tb-end-b').textContent = String(summary.scores.blue);
    this.endEl.querySelector('#tb-end-o').textContent = String(summary.scores.orange);
    this.endEl.querySelector('#tb-end-mvp').textContent = summary.mvpName ? `MVP • ${summary.mvpName}` : '';

    const tbody = this.endEl.querySelector('#tb-end-rows');
    const ordered = [...summary.rows].sort((a, b) => (a.team === b.team ? b.score - a.score : a.team === 'blue' ? -1 : 1));
    tbody.innerHTML = ordered
      .map(
        (r) => `<tr class="row-${r.team}${r.id === summary.mvpId ? ' is-mvp' : ''}">
          <td>${r.name}${r.id === summary.mvpId ? ' ★' : ''}</td>
          <td>${r.team.toUpperCase()}</td>
          <td><b>${r.score}</b></td>
          <td>${r.goals}</td>
          <td>${r.assists}</td>
          <td>${r.saves}</td>
          <td>${r.shots}</td>
        </tr>`,
      )
      .join('');
  }

  _launchDraft() {
    this.modalEl.classList.remove('is-open');
    this.modeSelEl.classList.remove('is-open');
    if (this.draft.mode === 'freeplay') {
      this.cb.onLaunchFreeplay({ team: this.draft.team, accentId: this.draft.accentId });
    } else {
      this.cb.onLaunchMatch({ ...this.draft });
    }
  }

  _syncModeSelection() {
    const diffLabel = this.draft.difficulty === 'allstar' ? 'ALL-STAR' : this.draft.difficulty.toUpperCase();
    const durLabel = fmtDur(this.draft.durationSeconds);
    const sub2 = this.menuEl.querySelector('#st-2v2-sub');
    if (sub2) sub2.textContent = `${diffLabel} BOTS • ${durLabel}`;
    const sub1 = this.modeSelEl.querySelector('#st-ms-1v1-sub');
    if (sub1) sub1.textContent = `HEAD TO HEAD • ${diffLabel} AI`;

    for (const t of this.menuEl.querySelectorAll('[data-menu-mode]')) {
      t.classList.toggle('is-selected', t.dataset.menuMode === this.draft.mode);
    }
    for (const p of this.modeSelEl.querySelectorAll('[data-ms-panel]')) {
      p.classList.toggle('is-active', p.dataset.msPanel === this.draft.mode);
    }
    for (const b of this.modeSelEl.querySelectorAll('[data-ms-diff]')) {
      b.classList.toggle('is-active', b.dataset.msDiff === this.draft.difficulty);
    }
    for (const b of this.modeSelEl.querySelectorAll('[data-ms-dur]')) {
      b.classList.toggle('is-active', Number(b.dataset.msDur) === this.draft.durationSeconds);
    }
    for (const b of this.modeSelEl.querySelectorAll('[data-ms-team]')) {
      b.classList.toggle('is-active', b.dataset.msTeam === this.draft.team);
    }
    const isFree = this.draft.mode === 'freeplay';
    this.modeSelEl.querySelector('#st-ms-diff-grp')?.classList.toggle('is-disabled', isFree);
    this.modeSelEl.querySelector('#st-ms-dur-grp')?.classList.toggle('is-disabled', isFree);
  }

  _wireSeg(name, onPick) {
    const wrap = this.modalEl.querySelector(`[data-seg="${name}"]`);
    if (!wrap) return;
    const buttons = [...wrap.querySelectorAll('button')];
    for (const btn of buttons) {
      btn.addEventListener('click', () => {
        for (const b of buttons) b.classList.toggle('is-active', b === btn);
        onPick(btn.dataset.val);
      });
    }
  }

  _setSegValue(name, val) {
    const wrap = this.modalEl.querySelector(`[data-seg="${name}"]`);
    if (!wrap) return;
    for (const b of wrap.querySelectorAll('button')) {
      b.classList.toggle('is-active', b.dataset.val === val);
    }
  }

  _syncSwatches() {
    for (const sw of this.modalEl.querySelectorAll('.tb-swatch')) {
      sw.classList.toggle('is-active', sw.dataset.val === this.draft.accentId);
    }
  }
}
