import { ACCENT_PRESETS } from '../utils/SaveManager.js';
import { getCarMeta } from '../graphics/cars/CarRegistry.js';

const ICONS = {
  volOn: '<svg viewBox="0 0 24 24"><path d="M3 10v4h4l5 5V5L7 10H3zm13.5 2c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>',
  volOff: '<svg viewBox="0 0 24 24"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><path d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.61l-1.92-3.32a.5.5 0 0 0-.59-.22l-2.39.96a7.1 7.1 0 0 0-1.62-.94l-.36-2.54a.5.5 0 0 0-.48-.41h-3.84a.5.5 0 0 0-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.5.5 0 0 0-.59.22L2.74 8.87a.5.5 0 0 0 .12.61l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.5.5 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.5.5 0 0 0-.12-.61l-2.01-1.58zM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2z"/></svg>',
  pad: '<svg viewBox="0 0 24 24"><path d="M21 6H3c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-10 7H8v3H6v-3H3v-2h3V8h2v3h3v2zm4.5 2a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm4-3a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z"/></svg>',
  bars: '<svg viewBox="0 0 24 24"><path d="M5 9.2h3V19H5V9.2zM10.6 5h2.8v14h-2.8V5zm5.6 8H19v6h-2.8v-6z"/></svg>',
  trophy: '<svg viewBox="0 0 24 24"><path d="M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94A5.01 5.01 0 0 0 11 15.9V19H7v2h10v-2h-4v-3.1a5.01 5.01 0 0 0 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2z"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
  car: '<svg class="st-dock-wm" viewBox="0 0 24 24"><path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"/></svg>',
  wrench: '<svg class="st-dock-wm" viewBox="0 0 24 24"><path d="M22.7 19l-9.1-9.1c.9-2.3.4-5-1.5-6.9-2-2-5-2.4-7.4-1.3L9 6 6 9 1.6 4.7C.4 7.1.9 10.1 2.9 12.1c1.9 1.9 4.6 2.4 6.9 1.5l9.1 9.1c.4.4 1 .4 1.4 0l2.3-2.3c.5-.4.5-1.1.1-1.4z"/></svg>',
  spray: '<svg class="st-dock-wm" viewBox="0 0 24 24"><path d="M18 4V3c0-.55-.45-1-1-1H5c-.55 0-1 .45-1 1v4c0 .55.45 1 1 1h12c.55 0 1-.45 1-1V6h1v4H9v11c0 .55.45 1 1 1h2c.55 0 1-.45 1-1v-9h8V4h-3z"/></svg>',
  bot: '<svg class="st-dock-wm" viewBox="0 0 24 24"><path d="M20 9V7c0-1.1-.9-2-2-2h-3c0-1.66-1.34-3-3-3S9 3.34 9 5H6c-1.1 0-2 .9-2 2v2c-1.66 0-3 1.34-3 3s1.34 3 3 3v4c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2v-4c1.66 0 3-1.34 3-3s-1.34-3-3-3z"/></svg>',
  board: '<svg class="st-dock-wm" viewBox="0 0 24 24"><path d="M7.5 21H2V9h5.5v12zm7.25-18h-5.5v18h5.5V3zM22 11h-5.5v10H22V11z"/></svg>',
};

const fmtDur = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/**
 * Stitch Frost League Arcade UI:
 * - Main Menu over the live 3D arena car (skewed header, floating chassis nameplate,
 *   asymmetrical skewed mode tile grid, Signal Yellow PLAY! CTA, 5-tab bottom dock)
 * - Full-screen Mode Select diagonal 4-panel overlay (BOT SETUP)
 * - Skewed slide-over modals for Settings, Controls, and Career Stats / Leaderboard
 * - Pause overlay and Match Summary table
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
      <div class="st-scrim-top"></div>
      <div class="st-scrim-bot"></div>
      <div class="st-scrim-right"></div>

      <!-- 1. TOP SKEWED HEADER BAR -->
      <header class="st-header">
        <div class="st-brand-wrap">
          <div class="st-stripes" aria-hidden="true"><i></i><b></b></div>
          <div class="st-logo">TURBO<span>BALL</span></div>
          <div class="st-vdiv" aria-hidden="true"></div>
          <div class="st-player-wrap">
            <span class="st-player-name" id="st-player-name">${this.save.settings.playerName || 'ADITYA'}</span>
            <span class="st-tier-pill" id="st-tier-pill"><span class="unskew">PRO TIER</span></span>
          </div>
        </div>

        <div class="st-header-right">
          <div class="st-telemetry-bar">
            <div class="st-tel-item"><span>WINS</span><strong class="c-gold" id="st-hdr-wins">0</strong></div>
            <div class="st-tel-sep"></div>
            <div class="st-tel-item"><span>STREAK</span><strong class="c-cyan" id="st-hdr-streak">0</strong></div>
            <div class="st-tel-sep"></div>
            <div class="st-tel-item"><span>CAREER</span><strong id="st-hdr-lvl">LVL 1</strong></div>
          </div>
          <button type="button" class="st-icon-btn" id="st-btn-mute" title="Toggle Audio">${ICONS.volOn}</button>
          <button type="button" class="st-icon-btn" id="st-btn-settings" title="Settings">${ICONS.gear}</button>
        </div>
      </header>

      <!-- 2. MIDDLE HERO AREA OVER LIVE 3D VEHICLE -->
      <main class="st-main">
        <div class="st-left-col">
          <aside class="st-quick-stack" aria-label="Quick Actions">
            <button type="button" class="st-icon-btn" id="st-qa-controls" title="Controls">${ICONS.pad}</button>
            <button type="button" class="st-icon-btn" id="st-qa-stats" title="Career Stats">${ICONS.bars}</button>
            <button type="button" class="st-icon-btn" id="st-qa-trophies" title="Leaderboard &amp; Records">${ICONS.trophy}</button>
          </aside>

          <div class="st-chassis-plate">
            <div class="st-chassis-kicker"><i></i><span>ACTIVE CHASSIS</span></div>
            <h1 class="st-chassis-name" id="st-car-name">TERMINATOR</h1>
            <div class="st-chassis-meta">
              <span id="st-car-class">CLASS S • ARMORED MUSCLE</span>
              <span class="st-stars" id="st-car-stars">★★★★<span class="off">★</span></span>
            </div>
          </div>
        </div>

        <!-- 3. RIGHT ASYMMETRICAL SKEWED MODE TILE GRID -->
        <section class="st-right-grid" aria-label="Game Modes">
          <button type="button" class="st-tile st-tile-hero" data-menu-mode="2v2">
            <img class="st-tile-bg" src="/assets/ui/mode_2v2.png" alt="2v2 Doubles" />
            <div class="st-tile-grad"></div>
            <div class="st-tile-badge"><span class="unskew">POPULAR</span></div>
            <div class="st-tile-copy">
              <h2>2V2 DOUBLES</h2>
              <span id="st-2v2-sub">PRO BOTS • 3:00</span>
            </div>
          </button>

          <div class="st-tile-row">
            <button type="button" class="st-tile st-tile-sub" data-menu-mode="1v1">
              <img class="st-tile-bg" src="/assets/ui/mode_1v1.png" alt="1v1 Duel" />
              <div class="st-tile-grad"></div>
              <div class="st-tile-copy">
                <h3>1V1 DUEL</h3>
                <span>HEAD TO HEAD</span>
              </div>
            </button>

            <button type="button" class="st-tile st-tile-sub" data-menu-mode="freeplay">
              <img class="st-tile-bg" src="/assets/ui/mode_freeplay.png" alt="Freeplay" />
              <div class="st-tile-grad"></div>
              <div class="st-tile-copy">
                <h3>FREEPLAY</h3>
                <span>OPEN PITCH</span>
              </div>
            </button>
          </div>

          <div class="st-cta-stack">
            <button type="button" class="st-mp-cta" id="st-mp-btn">
              <span>ONLINE / PARTY</span>
            </button>
            <button type="button" class="st-play-cta" id="st-play-btn">
              <span>PLAY!</span>
              ${ICONS.play}
            </button>
          </div>
        </section>
      </main>

      <!-- 4. BOTTOM FULL-WIDTH SKEWED NAVIGATION DOCK -->
      <nav class="st-dock" aria-label="Bottom Navigation">
        <button type="button" class="st-dock-tab is-active" id="st-dock-arsenal">
          ${ICONS.car}
          <span class="st-dock-label">ARSENAL <span class="st-dock-badge">8</span></span>
        </button>
        <button type="button" class="st-dock-tab" id="st-dock-garage">
          ${ICONS.wrench}
          <span class="st-dock-label">GARAGE</span>
        </button>
        <button type="button" class="st-dock-tab" id="st-dock-spray">
          ${ICONS.spray}
          <span class="st-dock-label">SPRAY STUDIO</span>
        </button>
        <button type="button" class="st-dock-tab" id="st-dock-mp">
          ${ICONS.bot}
          <span class="st-dock-label">MULTIPLAYER</span>
        </button>
        <button type="button" class="st-dock-tab" id="st-dock-modes">
          ${ICONS.play}
          <span class="st-dock-label">BOT SETUP</span>
        </button>
        <button type="button" class="st-dock-tab" id="st-dock-board">
          ${ICONS.board}
          <span class="st-dock-label">LEADERBOARD</span>
        </button>
      </nav>
    `;

    // Mode tiles click -> select (double click launches!)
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

    this.menuEl.querySelector('#st-play-btn').addEventListener('click', () => this._launchDraft());
    this.menuEl.querySelector('#st-mp-btn').addEventListener('click', () => this.cb.onOpenMultiplayer('online'));
    this.menuEl.querySelector('#st-dock-arsenal').addEventListener('click', () => this.cb.onOpenGarage('chassis'));
    this.menuEl.querySelector('#st-dock-garage').addEventListener('click', () => this.cb.onOpenGarage('paint'));
    this.menuEl.querySelector('#st-dock-spray').addEventListener('click', () => this.cb.onOpenGarage('spray'));
    this.menuEl.querySelector('#st-dock-mp').addEventListener('click', () => this.cb.onOpenMultiplayer('party'));
    this.menuEl.querySelector('#st-dock-modes').addEventListener('click', () => this.openModeSelect(true));
    this.menuEl.querySelector('#st-dock-board').addEventListener('click', () => this.showPanel('career'));

    this.menuEl.querySelector('#st-btn-mute').addEventListener('click', () => {
      const muted = !this.save.settings.muted;
      this.save.updateSettings({ muted });
      this.cb.onSettingsChange({ muted });
      this.syncSettingsUI();
    });
    this.menuEl.querySelector('#st-btn-settings').addEventListener('click', () => this.showPanel('settings'));
    this.menuEl.querySelector('#st-qa-controls').addEventListener('click', () => this.showPanel('controls'));
    this.menuEl.querySelector('#st-qa-stats').addEventListener('click', () => this.showPanel('career'));
    this.menuEl.querySelector('#st-qa-trophies').addEventListener('click', () => this.showPanel('career'));

    this.root.appendChild(this.menuEl);
  }

  _buildModeSelect() {
    this.modeSelEl = document.createElement('div');
    this.modeSelEl.className = 'st-modesel';
    this.modeSelEl.innerHTML = `
      <header class="st-modesel-nav">
        <span class="chev">«</span>
        <button type="button" class="is-active" data-ms-nav="home">HOME</button>
        <span class="sep">|</span>
        <button type="button" data-ms-nav="online">MULTIPLAYER</button>
        <span class="sep">|</span>
        <button type="button" data-ms-nav="arsenal">ARSENAL</button>
        <span class="sep">|</span>
        <button type="button" data-ms-nav="garage">GARAGE</button>
        <span class="sep">|</span>
        <button type="button" data-ms-nav="spray">SPRAY STUDIO</button>
        <span class="sep">|</span>
        <button type="button" data-ms-nav="settings">SETTINGS</button>
        <span class="chev">»</span>
      </header>

      <main class="st-ms-panels">
        <button type="button" class="st-ms-panel" data-ms-panel="1v1">
          <img src="/assets/ui/mode_1v1.png" alt="1v1 Duel" />
          <div class="st-ms-panel-grad"></div>
          <div class="st-ms-footer">
            <h3>1V1 DUEL</h3>
            <p id="st-ms-1v1-sub">HEAD TO HEAD • PRO AI</p>
          </div>
        </button>

        <button type="button" class="st-ms-panel" data-ms-panel="2v2">
          <img src="/assets/ui/mode_2v2.png" alt="2v2 Doubles" />
          <div class="st-ms-panel-grad"></div>
          <div class="st-ms-footer">
            <h3>2V2 DOUBLES</h3>
            <p>TEAM AERIAL CLASH</p>
          </div>
        </button>

        <button type="button" class="st-ms-panel" data-ms-panel="freeplay">
          <img src="/assets/ui/mode_freeplay.png" alt="Freeplay" />
          <div class="st-ms-panel-grad"></div>
          <div class="st-ms-footer">
            <h3>FREEPLAY</h3>
            <p>SOLO DRIFT &amp; DRILLS</p>
          </div>
        </button>

        <button type="button" class="st-ms-panel" data-ms-panel="arsenal">
          <img src="/assets/ui/mode_arsenal.png" alt="Arsenal &amp; Garage" />
          <div class="st-ms-panel-grad"></div>
          <div class="st-ms-footer">
            <h3>ARSENAL &amp; GARAGE</h3>
            <p>8 CUSTOM CHASSIS</p>
          </div>
        </button>
      </main>

      <footer class="st-ms-config">
        <div class="st-cfg-groups">
          <div class="st-cfg-group" id="st-ms-diff-grp">
            <span class="st-cfg-label">BOTS:</span>
            <button type="button" class="st-chip" data-ms-diff="rookie"><span class="unskew">ROOKIE</span></button>
            <button type="button" class="st-chip" data-ms-diff="pro"><span class="unskew">PRO</span></button>
            <button type="button" class="st-chip" data-ms-diff="allstar"><span class="unskew">ALL-STAR</span></button>
          </div>

          <div class="st-cfg-group" id="st-ms-dur-grp">
            <span class="st-cfg-label">TIME:</span>
            <button type="button" class="st-chip" data-ms-dur="120"><span class="unskew">2:00</span></button>
            <button type="button" class="st-chip" data-ms-dur="180"><span class="unskew">3:00</span></button>
            <button type="button" class="st-chip" data-ms-dur="300"><span class="unskew">5:00</span></button>
          </div>

          <div class="st-cfg-group">
            <span class="st-cfg-label">TEAM:</span>
            <button type="button" class="st-chip" data-ms-team="blue"><span class="unskew">BLUE</span></button>
            <button type="button" class="st-chip team-orange" data-ms-team="orange"><span class="unskew">ORANGE</span></button>
          </div>
        </div>

        <button type="button" class="st-ms-launch" id="st-ms-launch">
          <span class="unskew">LAUNCH MATCH</span>
          <span class="unskew" style="font-size:16px">▶</span>
        </button>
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
    this.modalEl.className = 'st-modal-backdrop';
    this.modalEl.innerHTML = `
      <div class="st-drawer-card">
        <div class="st-drawer-head">
          <h3 id="st-modal-title">SETTINGS</h3>
          <button type="button" class="st-icon-btn" id="st-modal-close" title="Close">
            <span class="unskew" style="font-family:var(--font-mono);font-size:15px">✕</span>
          </button>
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
            <label><input type="checkbox" id="tb-telemetry-check" /> Show Debug Telemetry (FPS / Draws · F3)</label>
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
            <div><kbd>Mouse</kbd><span>Drag to Orbit · Wheel to Zoom</span></div>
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
          <button type="button" class="tb-cta" id="tb-p-resume">RESUME</button>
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
          <b>WASD</b> Drive · <b>Shift</b> Boost · <b>Space ×2</b> Flip · <b>Ctrl/X</b> Drift · <b>V</b> Ball Cam · <b>Tab</b> Scoreboard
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
        <div class="tb-mvp" id="tb-end-mvp">MVP: PLAYER</div>
        <table class="tb-stats-table">
          <thead>
            <tr><th>PLAYER</th><th>TEAM</th><th>SCORE</th><th>G</th><th>A</th><th>SV</th><th>SH</th></tr>
          </thead>
          <tbody id="tb-end-rows"></tbody>
        </table>
        <div class="tb-end-btns">
          <button type="button" class="tb-cta" id="tb-end-rematch">REMATCH</button>
          <button type="button" class="tb-sec" id="tb-end-menu">MAIN MENU</button>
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
    const titles = { settings: 'SETTINGS', career: 'CAREER & LEADERBOARD', controls: 'CONTROLS' };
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
    const starEl = this.menuEl.querySelector('#st-car-stars');
    if (nameEl) nameEl.textContent = meta.name;
    const avg = (meta.stats.handling + meta.stats.armor + meta.stats.aero + meta.stats.turbo) / 4;
    const tier = avg >= 89 ? 'CLASS S+' : avg >= 84 ? 'CLASS S' : 'CLASS A';
    if (clsEl) clsEl.textContent = `${tier} • ${meta.classLabel.toUpperCase()}`;
    const filled = Math.max(3, Math.min(5, Math.round(avg / 19)));
    if (starEl) starEl.innerHTML = `${'★'.repeat(filled)}<span class="off">${'★'.repeat(5 - filled)}</span>`;
  }

  refreshCareerStats() {
    const c = this.save.career;
    const winsEl = this.menuEl.querySelector('#st-hdr-wins');
    const streakEl = this.menuEl.querySelector('#st-hdr-streak');
    const lvlEl = this.menuEl.querySelector('#st-hdr-lvl');
    const tierEl = this.menuEl.querySelector('#st-tier-pill .unskew');
    if (winsEl) winsEl.textContent = String(c.wins);
    if (streakEl) streakEl.textContent = String(c.streak ?? 0);
    if (lvlEl) lvlEl.textContent = `LVL ${this.save.getCareerLevel()}`;
    if (tierEl) tierEl.textContent = this.save.getTierLabel();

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
    const rematchBtn = this.endEl.querySelector('#tb-end-rematch');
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
      : `FASTEST GOAL · ${summary.fastestGoalKmh} KM/H`;
    this.endEl.querySelector('#tb-end-b').textContent = String(summary.scores.blue);
    this.endEl.querySelector('#tb-end-o').textContent = String(summary.scores.orange);
    this.endEl.querySelector('#tb-end-mvp').textContent = summary.mvpName ? `MVP · ${summary.mvpName}` : '';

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
