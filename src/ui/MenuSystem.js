import { ACCENT_PRESETS } from '../utils/SaveManager.js';
import { getCarMeta } from '../graphics/cars/CarRegistry.js';

const ICONS = {
  logo: '<svg class="tb-emblem" viewBox="0 0 36 36" fill="none" aria-hidden="true"><path d="M4 8H16L24 18L16 28H4L12 18L4 8Z" fill="currentColor"/><path d="M18 8H25L33 18L25 28H18L26 18L18 8Z" fill="#F8FAFC"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
  bolt: '<svg viewBox="0 0 24 24"><path d="M11 21h-1l1-7H7.5c-.58 0-.57-.32-.38-.66.19-.34.05-.08.07-.12C8.48 10.94 10.42 7.54 13 3h1l-1 7h3.5c.49 0 .56.33.47.51l-.07.15C12.96 17.55 11 21 11 21z"/></svg>',
  car: '<svg viewBox="0 0 24 24"><path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"/></svg>',
  paint: '<svg viewBox="0 0 24 24"><path d="M18 4V3c0-.55-.45-1-1-1H5c-.55 0-1 .45-1 1v4c0 .55.45 1 1 1h12c.55 0 1-.45 1-1V6h1v4H9v11c0 .55.45 1 1 1h2c.55 0 1-.45 1-1v-9h8V4h-3z"/></svg>',
  trophy: '<svg viewBox="0 0 24 24"><path d="M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94A5.01 5.01 0 0 0 11 15.9V19H7v2h10v-2h-4v-3.1a5.01 5.01 0 0 0 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2z"/></svg>',
  badge: '<svg viewBox="0 0 24 24"><path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3zm-1.06 13.54L7.4 12l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41-5.64 5.66z"/></svg>',
  pad: '<svg viewBox="0 0 24 24"><path d="M21 6H3c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-10 7H8v3H6v-3H3v-2h3V8h2v3h3v2zm4.5 2a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm4-3a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z"/></svg>',
  volOn: '<svg viewBox="0 0 24 24"><path d="M3 10v4h4l5 5V5L7 10H3zm13.5 2c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>',
  volOff: '<svg viewBox="0 0 24 24"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><path d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.61l-1.92-3.32a.5.5 0 0 0-.59-.22l-2.39.96a7.1 7.1 0 0 0-1.62-.94l-.36-2.54a.5.5 0 0 0-.48-.41h-3.84a.5.5 0 0 0-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.5.5 0 0 0-.59.22L2.74 8.87a.5.5 0 0 0 .12.61l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.5.5 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.5.5 0 0 0-.12-.61l-2.01-1.58zM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2z"/></svg>',
  tune: '<svg viewBox="0 0 24 24"><path d="M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z"/></svg>',
  arrow: '<svg viewBox="0 0 24 24"><path d="M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z"/></svg>',
  dblArrow: '<svg viewBox="0 0 24 24"><path d="M6.41 6L5 7.41 9.58 12 5 16.59 6.41 18l6-6z"/><path d="M13 6l-1.41 1.41L16.17 12l-4.58 4.59L13 18l6-6z"/></svg>',
};

const fmtDur = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
const DIFF_ORDER = ['rookie', 'pro', 'allstar'];
const DUR_ORDER = [120, 180, 300];
const MODE_META = {
  '1v1': { eyebrow: 'HEAD TO HEAD', title: '1V1 DUEL', img: '/assets/ui/mode_1v1.png' },
  '2v2': { eyebrow: 'TEAM ARENA', title: '2V2 DOUBLES', img: '/assets/ui/mode_2v2.png' },
  freeplay: { eyebrow: 'OPEN PITCH', title: 'FREEPLAY', img: '/assets/ui/mode_freeplay.png' },
  online: { eyebrow: 'MULTIPLAYER HUB', title: 'ONLINE / PARTY', img: '/assets/ui/mode_arsenal.png' },
};

/**
 * Smoked-Glass Broadcast Menu System faithful to turboball_main_menu.html:
 * - Floating top broadcast bar (logo emblem, 5-tab smoked-glass strip, driver badge & icon buttons)
 * - Wide-open live 3D glacial stadium & active vehicle center showcase
 * - Bottom-left automotive chassis plaque with CUSTOMIZE → trigger
 * - Bottom-right chamfered 420px Match Command Deck (4-tab mode switcher, showcase window,
 *   interactive inline chips for Bots / Time / Team, and chamfered #FF5A00 PLAY MATCH button)
 * - Full-screen Mode Select configurator, Settings/Career/Controls drawer, Pause & Summary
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
      mode: s.lastMode ?? '1v1',
      difficulty: s.lastDifficulty ?? 'pro',
      durationSeconds: s.lastDuration ?? 180,
      team: s.preferredTeam ?? 'blue',
      accentId: s.accentId ?? 'ice-cyan',
    };
    this._deckTab = this.draft.mode;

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
      <div class="tb-vignette-top"></div>
      <div class="tb-vignette-bl"></div>
      <div class="tb-vignette-bottom"></div>

      <!-- 1. FLOATING TOP BROADCAST BAR -->
      <header class="tb-topbar">
        <div class="tb-brand">
          ${ICONS.logo}
          <span class="tb-wordmark">TURBOBALL</span>
        </div>

        <nav class="tb-navstrip smoked-glass carbon-micro" aria-label="Primary Broadcast Navigation">
          <button type="button" class="tb-navtab is-active" data-nav-tab="play" id="tb-nav-play">
            <span class="tb-nav-ico">${ICONS.play}</span>
            <span>PLAY</span>
            <span class="tb-nav-ind"></span>
          </button>
          <button type="button" class="tb-navtab" data-nav-tab="arsenal" id="st-dock-arsenal">
            <span class="tb-nav-ico">${ICONS.bolt}</span>
            <span>ARSENAL</span>
            <sup class="tb-nav-sup">08</sup>
            <span class="tb-nav-ind"></span>
          </button>
          <button type="button" class="tb-navtab" data-nav-tab="garage" id="st-dock-garage">
            <span class="tb-nav-ico">${ICONS.car}</span>
            <span>GARAGE</span>
            <span class="tb-nav-ind"></span>
          </button>
          <button type="button" class="tb-navtab" data-nav-tab="spray" id="st-dock-spray">
            <span class="tb-nav-ico">${ICONS.paint}</span>
            <span>SPRAY STUDIO</span>
            <span class="tb-nav-ind"></span>
          </button>
          <button type="button" class="tb-navtab" data-nav-tab="career" id="st-dock-board">
            <span class="tb-nav-ico">${ICONS.trophy}</span>
            <span>CAREER</span>
            <span class="tb-nav-ind"></span>
          </button>
        </nav>

        <div class="tb-top-right">
          <div class="tb-driver-plate smoked-glass carbon-micro">
            <span class="tb-driver-ico">${ICONS.badge}</span>
            <strong id="st-player-name">${this.save.settings.playerName || 'ADITYA'}</strong>
            <span class="tb-vsep"></span>
            <span class="tb-driver-meta" id="st-hdr-meta">LVL 01 / 0 WINS</span>
          </div>

          <div class="tb-util-btns">
            <button type="button" class="tb-icon-btn smoked-glass" id="st-qa-controls" title="Controls">${ICONS.pad}</button>
            <button type="button" class="tb-icon-btn smoked-glass" id="st-btn-mute" title="Audio">${ICONS.volOn}</button>
            <button type="button" class="tb-icon-btn smoked-glass" id="st-btn-settings" title="Settings">${ICONS.gear}</button>
          </div>
        </div>
      </header>

      <!-- 2. BOTTOM HUD: CHASSIS PLAQUE (LEFT) + MATCH COMMAND DECK (RIGHT) -->
      <div class="tb-bottom-wrap">
        <div class="tb-bottom-row">
          <!-- Bottom-Left Automotive Chassis Plaque -->
          <section class="tb-chassis-plaque" aria-label="Active Chassis">
            <div class="tb-chassis-kicker">
              <span class="tb-kicker-bar"></span>
              <span>ACTIVE CHASSIS // CUSTOM BUILD</span>
            </div>
            <h1 class="tb-chassis-title" id="st-car-name">TERMINATOR</h1>
            <div class="tb-chassis-meta-row">
              <span id="st-car-class">CLASS: ARMORED MUSCLE</span>
              <span class="tb-vsep"></span>
              <span>TURBO RIG</span>
              <span class="tb-vsep"></span>
              <button type="button" class="tb-customize-btn" id="tb-btn-customize">
                <span>CUSTOMIZE</span>
                ${ICONS.arrow}
              </button>
            </div>
          </section>

          <!-- Bottom-Right Unified Match Command Deck (~420px chamfered console) -->
          <section class="tb-cmd-deck smoked-glass carbon-micro chamfer-tr" aria-label="Match Command Deck">
            <div class="tb-mode-tabs" role="tablist">
              <button type="button" class="tb-mode-tab is-active" data-deck-mode="1v1">1V1 DUEL</button>
              <button type="button" class="tb-mode-tab" data-deck-mode="2v2">2V2</button>
              <button type="button" class="tb-mode-tab" data-deck-mode="freeplay">FREEPLAY</button>
              <button type="button" class="tb-mode-tab" data-deck-mode="online">
                <i class="tb-online-dot"></i>
                <span>ONLINE</span>
              </button>
            </div>

            <div class="tb-deck-preview">
              <img id="deck-mode-img" src="/assets/ui/mode_1v1.png" alt="Match Mode Preview" />
              <div class="tb-vignette-diag"></div>

              <div class="tb-deck-overlay">
                <div class="tb-deck-head">
                  <div>
                    <span class="tb-deck-eyebrow" id="deck-mode-eyebrow">HEAD TO HEAD</span>
                    <h2 class="tb-deck-title" id="deck-mode-title">1V1 DUEL</h2>
                  </div>
                  <button type="button" class="tb-tune-btn" id="st-dock-modes" title="Configure Match &amp; Bot Rules">${ICONS.tune}</button>
                </div>

                <div class="tb-deck-chips" id="deck-mode-chips">
                  <button type="button" class="tb-chip" id="tb-chip-bots">PRO BOTS</button>
                  <button type="button" class="tb-chip is-ice" id="tb-chip-timer">3:00</button>
                  <button type="button" class="tb-chip is-team" id="tb-chip-team">BLUE TEAM</button>
                </div>
              </div>
            </div>

            <div class="tb-deck-foot">
              <button type="button" class="tb-play-cta chamfer-cta cta-sheen" id="st-play-btn">
                <span id="tb-play-label">PLAY MATCH</span>
                ${ICONS.dblArrow}
              </button>
            </div>
          </section>
        </div>

        <!-- 3. MINIMAL BOTTOM-CENTER KEYBIND STRIP -->
        <footer class="tb-keystrip" aria-label="Shortcuts">
          <span><kbd>ENTER</kbd> Play</span>
          <span class="tb-kdot">•</span>
          <span><kbd>G</kbd> Garage</span>
          <span class="tb-kdot">•</span>
          <span><kbd>TAB</kbd> Scoreboard</span>
          <span class="tb-kdot">•</span>
          <span><kbd>ESC</kbd> Menu</span>
        </footer>
      </div>
    `;

    // Top broadcast tabs
    this.menuEl.querySelector('#tb-nav-play').addEventListener('click', () => this._launchDraft());
    this.menuEl.querySelector('#st-dock-arsenal').addEventListener('click', () => this.cb.onOpenGarage('chassis'));
    this.menuEl.querySelector('#st-dock-garage').addEventListener('click', () => this.cb.onOpenGarage('paint'));
    this.menuEl.querySelector('#st-dock-spray').addEventListener('click', () => this.cb.onOpenGarage('spray'));
    this.menuEl.querySelector('#st-dock-board').addEventListener('click', () => this.showPanel('career'));
    this.menuEl.querySelector('#tb-btn-customize').addEventListener('click', () => this.cb.onOpenGarage('paint'));

    // Utility buttons
    this.menuEl.querySelector('#st-qa-controls').addEventListener('click', () => this.showPanel('controls'));
    this.menuEl.querySelector('#st-btn-mute').addEventListener('click', () => {
      const muted = !this.save.settings.muted;
      this.save.updateSettings({ muted });
      this.cb.onSettingsChange({ muted });
      this.syncSettingsUI();
    });
    this.menuEl.querySelector('#st-btn-settings').addEventListener('click', () => this.showPanel('settings'));

    // Command Deck mode tabs
    for (const tab of this.menuEl.querySelectorAll('[data-deck-mode]')) {
      tab.addEventListener('click', () => {
        const key = tab.dataset.deckMode;
        if (key === 'online' && this._deckTab === 'online') {
          this.cb.onOpenMultiplayer('online');
          return;
        }
        this._deckTab = key;
        if (key !== 'online') {
          this.draft.mode = key;
          this.save.updateSettings({ lastMode: key });
        }
        this._syncModeSelection();
      });
    }

    // Inline setting chips cycle live!
    this.menuEl.querySelector('#tb-chip-bots').addEventListener('click', () => {
      if (this._deckTab === 'freeplay') return;
      if (this._deckTab === 'online') {
        this.cb.onOpenMultiplayer('online');
        return;
      }
      const next = DIFF_ORDER[(DIFF_ORDER.indexOf(this.draft.difficulty) + 1) % DIFF_ORDER.length];
      this.draft.difficulty = next;
      this.save.updateSettings({ lastDifficulty: next });
      this._syncModeSelection();
    });
    this.menuEl.querySelector('#tb-chip-timer').addEventListener('click', () => {
      if (this._deckTab === 'freeplay') return;
      if (this._deckTab === 'online') {
        this.cb.onOpenMultiplayer('party');
        return;
      }
      const next = DUR_ORDER[(DUR_ORDER.indexOf(this.draft.durationSeconds) + 1) % DUR_ORDER.length];
      this.draft.durationSeconds = next;
      this.save.updateSettings({ lastDuration: next });
      this._syncModeSelection();
    });
    this.menuEl.querySelector('#tb-chip-team').addEventListener('click', () => {
      if (this._deckTab === 'freeplay') return;
      if (this._deckTab === 'online') {
        this.cb.onOpenMultiplayer('party');
        return;
      }
      const next = this.draft.team === 'blue' ? 'orange' : 'blue';
      this.draft.team = next;
      this.save.updateSettings({ preferredTeam: next });
      this.cb.onTeamChange(next);
      this._syncModeSelection();
    });

    this.menuEl.querySelector('#st-dock-modes').addEventListener('click', () => this.openModeSelect(true));
    this.menuEl.querySelector('#st-play-btn').addEventListener('click', () => {
      if (this._deckTab === 'online') {
        this.cb.onOpenMultiplayer('online');
      } else {
        this._launchDraft();
      }
    });

    this.root.appendChild(this.menuEl);
  }

  _buildModeSelect() {
    this.modeSelEl = document.createElement('div');
    this.modeSelEl.className = 'tb-modesel';
    this.modeSelEl.innerHTML = `
      <header class="tb-modesel-nav">
        <button type="button" class="is-active" data-ms-nav="home">HOME</button>
        <button type="button" data-ms-nav="online">MULTIPLAYER</button>
        <button type="button" data-ms-nav="arsenal">ARSENAL</button>
        <button type="button" data-ms-nav="garage">GARAGE</button>
        <button type="button" data-ms-nav="spray">SPRAY STUDIO</button>
        <button type="button" data-ms-nav="settings">SETTINGS</button>
      </header>

      <main class="tb-ms-panels">
        <button type="button" class="tb-ms-panel" data-ms-panel="1v1">
          <img src="/assets/ui/mode_1v1.png" alt="1v1 Duel" />
          <div class="tb-ms-grad"></div>
          <div class="tb-ms-footer">
            <h3>1V1 DUEL</h3>
            <p id="st-ms-1v1-sub">HEAD TO HEAD • PRO AI</p>
          </div>
        </button>

        <button type="button" class="tb-ms-panel" data-ms-panel="2v2">
          <img src="/assets/ui/mode_2v2.png" alt="2v2 Doubles" />
          <div class="tb-ms-grad"></div>
          <div class="tb-ms-footer">
            <h3>2V2 DOUBLES</h3>
            <p>TEAM AERIAL CLASH</p>
          </div>
        </button>

        <button type="button" class="tb-ms-panel" data-ms-panel="freeplay">
          <img src="/assets/ui/mode_freeplay.png" alt="Freeplay" />
          <div class="tb-ms-grad"></div>
          <div class="tb-ms-footer">
            <h3>FREEPLAY</h3>
            <p>SOLO DRIFT &amp; DRILLS</p>
          </div>
        </button>

        <button type="button" class="tb-ms-panel" data-ms-panel="arsenal">
          <img src="/assets/ui/mode_arsenal.png" alt="Arsenal &amp; Garage" />
          <div class="tb-ms-grad"></div>
          <div class="tb-ms-footer">
            <h3>ARSENAL &amp; GARAGE</h3>
            <p>8 CUSTOM CHASSIS</p>
          </div>
        </button>
      </main>

      <footer class="tb-ms-config smoked-glass carbon-micro">
        <div class="tb-cfg-groups">
          <div class="tb-cfg-group" id="st-ms-diff-grp">
            <span class="tb-cfg-label">BOTS</span>
            <button type="button" class="tb-cfg-chip" data-ms-diff="rookie">ROOKIE</button>
            <button type="button" class="tb-cfg-chip" data-ms-diff="pro">PRO</button>
            <button type="button" class="tb-cfg-chip" data-ms-diff="allstar">ALL-STAR</button>
          </div>

          <div class="tb-cfg-group" id="st-ms-dur-grp">
            <span class="tb-cfg-label">TIME</span>
            <button type="button" class="tb-cfg-chip" data-ms-dur="120">2:00</button>
            <button type="button" class="tb-cfg-chip" data-ms-dur="180">3:00</button>
            <button type="button" class="tb-cfg-chip" data-ms-dur="300">5:00</button>
          </div>

          <div class="tb-cfg-group">
            <span class="tb-cfg-label">TEAM</span>
            <button type="button" class="tb-cfg-chip is-blue" data-ms-team="blue">BLUE</button>
            <button type="button" class="tb-cfg-chip is-orange" data-ms-team="orange">ORANGE</button>
          </div>
        </div>

        <button type="button" class="tb-play-cta chamfer-cta cta-sheen is-ms" id="st-ms-launch">
          <span>LAUNCH MATCH</span>
          ${ICONS.dblArrow}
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
        this._deckTab = id;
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
    this.modalEl.className = 'tb-modal-backdrop';
    this.modalEl.innerHTML = `
      <div class="tb-drawer-card smoked-glass carbon-micro chamfer-tr">
        <div class="tb-drawer-head">
          <h3 id="st-modal-title">SETTINGS</h3>
          <button type="button" class="tb-icon-btn" id="st-modal-close" title="Close">✕</button>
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
          <div class="tb-field">
            <div class="tb-label">MOUSE SENSITIVITY <b id="tb-sens-read">1.0×</b></div>
            <input type="range" id="tb-sens-slider" min="30" max="200" step="5" class="tb-slider" />
          </div>
          <div class="tb-field">
            <div class="tb-label">TOUCH CONTROLS</div>
            <div class="tb-seg" data-seg="touch">
              <button type="button" data-val="auto">AUTO</button>
              <button type="button" data-val="on">ALWAYS ON</button>
              <button type="button" data-val="off">OFF</button>
            </div>
          </div>
          <div class="tb-field">
            <div class="tb-label">TOUCH OPACITY <b id="tb-topa-read">90%</b></div>
            <input type="range" id="tb-topa-slider" min="35" max="100" step="5" class="tb-slider" />
          </div>
          <div class="tb-field">
            <div class="tb-label">TOUCH SIZE <b id="tb-tsz-read">1.0×</b></div>
            <input type="range" id="tb-tsz-slider" min="75" max="125" step="5" class="tb-slider" />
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
            <div><kbd>V</kbd><span>Recenter Camera Behind Car</span></div>
            <div><kbd>C</kbd><span>Cycle Camera (Mouse POV / Overview / Orbit)</span></div>
            <div><kbd>Click / Mouse</kbd><span>Lock Mouse POV • Wheel to Zoom</span></div>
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
    this._wireSeg('touch', (v) => {
      this.save.updateSettings({ touchControls: v });
      this.cb.onSettingsChange({ touchControls: v });
    });
    this.modalEl.querySelector('#tb-topa-slider').addEventListener('input', (e) => {
      const touchOpacity = Number(e.target.value) / 100;
      this.modalEl.querySelector('#tb-topa-read').textContent = `${e.target.value}%`;
      this.save.updateSettings({ touchOpacity });
      this.cb.onSettingsChange({ touchOpacity });
    });
    this.modalEl.querySelector('#tb-tsz-slider').addEventListener('input', (e) => {
      const touchScale = Number(e.target.value) / 100;
      this.modalEl.querySelector('#tb-tsz-read').textContent = `${touchScale.toFixed(2).replace(/\.?0+$/, '')}×`;
      this.save.updateSettings({ touchScale });
      this.cb.onSettingsChange({ touchScale });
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
    this.modalEl.querySelector('#tb-sens-slider').addEventListener('input', (e) => {
      const mouseSensitivity = Number(e.target.value) / 100;
      this.modalEl.querySelector('#tb-sens-read').textContent = `${mouseSensitivity.toFixed(2).replace(/\.?0+$/, '')}×`;
      this.save.updateSettings({ mouseSensitivity });
      this.cb.onSettingsChange({ mouseSensitivity });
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
      <div class="tb-modal-card tb-pause-card smoked-glass carbon-micro chamfer-tr">
        <div class="tb-pause-head">
          <div class="tb-kicker">MATCH PAUSED</div>
          <h2 class="tb-heading">PAUSED</h2>
        </div>
        <button type="button" class="tb-play-cta chamfer-cta cta-sheen is-sm tb-pause-resume" id="tb-p-resume"><span>RESUME MATCH</span></button>
        <div class="tb-pause-grid">
          <button type="button" class="tb-sec" id="tb-p-restart">RESTART MATCH</button>
          <button type="button" class="tb-sec" id="tb-p-settings">SETTINGS</button>
          <button type="button" class="tb-sec" id="tb-p-qual">QUALITY: HIGH</button>
          <button type="button" class="tb-sec" id="tb-p-mute">AUDIO: ON</button>
          <div class="tb-pause-fov tb-span-2">
            <span>FOV <b id="tb-p-fov-val">62°</b></span>
            <input type="range" id="tb-p-fov" min="52" max="78" step="1" class="tb-slider" />
          </div>
          <button type="button" class="tb-sec tb-span-2 tb-pause-exit" id="tb-p-menu">MAIN MENU</button>
        </div>
        <div class="tb-mini-keys">
          <b>WASD</b> Drive • <b>Shift</b> Boost • <b>Space ×2</b> Flip • <b>Ctrl/X</b> Drift • <b>Mouse</b> POV • <b>V</b> Recenter • <b>Tab</b> Scoreboard
        </div>
      </div>
    `;
    this.pauseEl.querySelector('#tb-p-resume').addEventListener('click', () => this.cb.onResume());
    this.pauseEl.querySelector('#tb-p-restart').addEventListener('click', () => this.cb.onRestart());
    this.pauseEl.querySelector('#tb-p-settings').addEventListener('click', () => this.showPanel('settings'));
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
      <div class="tb-summary-card smoked-glass carbon-micro chamfer-tr">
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
          <button type="button" class="tb-play-cta chamfer-cta cta-sheen is-sm" id="tb-end-rematch"><span>REMATCH</span></button>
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
    if (clsEl) clsEl.textContent = `CLASS: ${meta.classLabel.toUpperCase()}`;
  }

  refreshCareerStats() {
    const c = this.save.career;
    const metaEl = this.menuEl.querySelector('#st-hdr-meta');
    const lvl = String(this.save.getCareerLevel()).padStart(2, '0');
    if (metaEl) metaEl.textContent = `LVL ${lvl} / ${c.wins} ${c.wins === 1 ? 'WIN' : 'WINS'}`;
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
    const sensVal = Math.round((s.mouseSensitivity ?? 1.0) * 100);
    this.modalEl.querySelector('#tb-sens-slider').value = String(sensVal);
    this.modalEl.querySelector('#tb-sens-read').textContent = `${(sensVal / 100).toFixed(2).replace(/\.?0+$/, '')}×`;
    this._setSegValue('touch', s.touchControls ?? 'auto');
    const topa = Math.round((s.touchOpacity ?? 0.9) * 100);
    this.modalEl.querySelector('#tb-topa-slider').value = String(topa);
    this.modalEl.querySelector('#tb-topa-read').textContent = `${topa}%`;
    const tsz = Math.round((s.touchScale ?? 1.0) * 100);
    this.modalEl.querySelector('#tb-tsz-slider').value = String(tsz);
    this.modalEl.querySelector('#tb-tsz-read').textContent = `${(tsz / 100).toFixed(2).replace(/\.?0+$/, '')}×`;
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
    const key = this._deckTab || this.draft.mode;
    const meta = MODE_META[key] ?? MODE_META['1v1'];
    const diffLabel = this.draft.difficulty === 'allstar' ? 'ALL-STAR BOTS' : `${this.draft.difficulty.toUpperCase()} BOTS`;
    const durLabel = fmtDur(this.draft.durationSeconds);

    const img = this.menuEl.querySelector('#deck-mode-img');
    const eye = this.menuEl.querySelector('#deck-mode-eyebrow');
    const title = this.menuEl.querySelector('#deck-mode-title');
    const cBots = this.menuEl.querySelector('#tb-chip-bots');
    const cTime = this.menuEl.querySelector('#tb-chip-timer');
    const cTeam = this.menuEl.querySelector('#tb-chip-team');
    const playLbl = this.menuEl.querySelector('#tb-play-label');

    if (img) img.src = meta.img;
    if (eye) eye.textContent = meta.eyebrow;
    if (title) title.textContent = meta.title;
    if (playLbl) playLbl.textContent = key === 'online' ? 'OPEN MULTIPLAYER' : 'PLAY MATCH';

    if (cBots && cTime && cTeam) {
      if (key === 'freeplay') {
        cBots.textContent = 'UNLIMITED BOOST';
        cTime.textContent = 'NO TIMER';
        cTeam.textContent = 'SOLO';
        cTeam.classList.remove('is-orange');
      } else if (key === 'online') {
        cBots.textContent = 'RANDOM QUEUE';
        cTime.textContent = 'FRIEND PARTY';
        cTeam.textContent = '1V1 / 2V2';
        cTeam.classList.remove('is-orange');
      } else {
        cBots.textContent = diffLabel;
        cTime.textContent = durLabel;
        cTeam.textContent = this.draft.team === 'orange' ? 'ORANGE TEAM' : 'BLUE TEAM';
        cTeam.classList.toggle('is-orange', this.draft.team === 'orange');
      }
    }

    for (const t of this.menuEl.querySelectorAll('[data-deck-mode]')) {
      t.classList.toggle('is-active', t.dataset.deckMode === key);
    }

    const sub1 = this.modeSelEl.querySelector('#st-ms-1v1-sub');
    if (sub1) sub1.textContent = `HEAD TO HEAD • ${diffLabel}`;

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
