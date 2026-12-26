import { ACCENT_PRESETS } from '../utils/SaveManager.js';

/**
 * Esports frosted-glass overlay menus:
 * - MAIN_MENU left sidebar (PLAY setup drawer, TRAINING/FREEPLAY, CAREER STATS, SETTINGS, CONTROLS)
 * - PAUSED overlay (Resume, Restart, Quick Camera/Audio Settings, Controls, Main Menu)
 * - MATCH_END full-width summary (VICTORY/DEFEAT/OVERTIME VICTORY, MVP badge, roster stats table)
 */
export class MenuSystem {
  constructor(rootEl, saveManager, callbacks = {}) {
    this.root = rootEl;
    this.save = saveManager;
    this.cb = {
      onLaunchMatch: callbacks.onLaunchMatch ?? (() => {}),
      onLaunchFreeplay: callbacks.onLaunchFreeplay ?? (() => {}),
      onOpenGarage: callbacks.onOpenGarage ?? (() => {}),
      onAccentChange: callbacks.onAccentChange ?? (() => {}),
      onTeamChange: callbacks.onTeamChange ?? (() => {}),
      onSettingsChange: callbacks.onSettingsChange ?? (() => {}),
      onResume: callbacks.onResume ?? (() => {}),
      onRestart: callbacks.onRestart ?? (() => {}),
      onMainMenu: callbacks.onMainMenu ?? (() => {}),
      onCycleQuality: callbacks.onCycleQuality ?? (() => {}),
    };

    const s = saveManager.settings;
    this.draft = {
      mode: s.lastMode ?? '1v1',
      difficulty: s.lastDifficulty ?? 'pro',
      durationSeconds: s.lastDuration ?? 180,
      team: s.preferredTeam ?? 'blue',
      accentId: s.accentId ?? 'ice-cyan',
    };
    this._activePanel = 'play';

    this._buildMainMenu();
    this._buildPauseMenu();
    this._buildEndScreen();
    this.syncSettingsUI();
    this.refreshCareerStats();
  }

  _buildMainMenu() {
    this.menuEl = document.createElement('div');
    this.menuEl.className = 'tb-overlay tb-menu-overlay';
    this.menuEl.innerHTML = `
      <aside class="tb-sidebar">
        <div class="tb-brand">
          <div class="tb-kicker">GLACIAL DOME</div>
          <h1 class="tb-logo">TURBO<span>BALL</span></h1>
        </div>
        <nav class="tb-nav">
          <button type="button" class="tb-nav-btn is-active" data-panel="play">PLAY</button>
          <button type="button" class="tb-nav-btn tb-nav-garage" id="tb-open-garage">ARSENAL / GARAGE</button>
          <button type="button" class="tb-nav-btn" id="tb-quick-freeplay">TRAINING / FREEPLAY</button>
          <button type="button" class="tb-nav-btn" data-panel="career">CAREER STATS</button>
          <button type="button" class="tb-nav-btn" data-panel="settings">SETTINGS</button>
          <button type="button" class="tb-nav-btn" data-panel="controls">CONTROLS</button>
        </nav>
        <div class="tb-menu-foot">Single-Player · Glacial Ice Arena</div>
      </aside>

      <section class="tb-drawer" data-drawer="play">
        <div class="tb-drawer-title">MATCH SETUP</div>

        <div class="tb-field">
          <div class="tb-label">GAME MODE</div>
          <div class="tb-seg" data-seg="mode">
            <button type="button" data-val="1v1">1v1 DUEL</button>
            <button type="button" data-val="2v2">2v2 DOUBLES</button>
            <button type="button" data-val="freeplay">FREEPLAY</button>
          </div>
        </div>

        <div class="tb-field" id="tb-field-diff">
          <div class="tb-label">BOT DIFFICULTY</div>
          <div class="tb-seg" data-seg="difficulty">
            <button type="button" data-val="rookie">ROOKIE</button>
            <button type="button" data-val="pro">PRO</button>
            <button type="button" data-val="allstar">ALL-STAR</button>
          </div>
        </div>

        <div class="tb-field" id="tb-field-dur">
          <div class="tb-label">MATCH LENGTH</div>
          <div class="tb-seg" data-seg="duration">
            <button type="button" data-val="120">2:00</button>
            <button type="button" data-val="180">3:00</button>
            <button type="button" data-val="300">5:00</button>
          </div>
        </div>

        <div class="tb-field">
          <div class="tb-label">YOUR TEAM</div>
          <div class="tb-seg tb-seg-2" data-seg="team">
            <button type="button" data-val="blue" class="team-opt-blue">BLUE</button>
            <button type="button" data-val="orange" class="team-opt-orange">ORANGE</button>
          </div>
        </div>

        <div class="tb-field">
          <div class="tb-label">CAR ACCENT &amp; BOOST THEME</div>
          <div class="tb-swatches" id="tb-swatches"></div>
        </div>

        <button type="button" class="tb-cta" id="tb-launch-btn">LAUNCH MATCH</button>
      </section>

      <section class="tb-drawer" data-drawer="career">
        <div class="tb-drawer-title">CAREER STATS</div>
        <div class="tb-stat-grid" id="tb-career-grid"></div>
      </section>

      <section class="tb-drawer" data-drawer="settings">
        <div class="tb-drawer-title">SETTINGS</div>
        <div class="tb-field">
          <div class="tb-label">GRAPHICS QUALITY</div>
          <div class="tb-seg" data-seg="quality">
            <button type="button" data-val="low">LOW</button>
            <button type="button" data-val="medium">MEDIUM</button>
            <button type="button" data-val="high">HIGH</button>
          </div>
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
      </section>

      <section class="tb-drawer" data-drawer="controls">
        <div class="tb-drawer-title">CONTROLS</div>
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
      </section>
    `;

    // Wire accent swatches
    const swatchWrap = this.menuEl.querySelector('#tb-swatches');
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

    // Wire navigation tabs
    for (const btn of this.menuEl.querySelectorAll('.tb-nav-btn[data-panel]')) {
      btn.addEventListener('click', () => this.showPanel(btn.dataset.panel));
    }
    this.menuEl.querySelector('#tb-open-garage').addEventListener('click', () => {
      this.cb.onOpenGarage();
    });
    this.menuEl.querySelector('#tb-quick-freeplay').addEventListener('click', () => {
      this.cb.onLaunchFreeplay({
        team: this.draft.team,
        accentId: this.draft.accentId,
      });
    });

    this._wireSeg('mode', (v) => {
      this.draft.mode = v;
      this.save.updateSettings({ lastMode: v });
      this._syncModeDisables();
    });
    this._wireSeg('difficulty', (v) => {
      this.draft.difficulty = v;
      this.save.updateSettings({ lastDifficulty: v });
    });
    this._wireSeg('duration', (v) => {
      this.draft.durationSeconds = Number(v);
      this.save.updateSettings({ lastDuration: this.draft.durationSeconds });
    });
    this._wireSeg('team', (v) => {
      this.draft.team = v;
      this.save.updateSettings({ preferredTeam: v });
      this.cb.onTeamChange(v);
    });
    this._wireSeg('quality', (v) => {
      this.save.updateSettings({ quality: v });
      this.cb.onSettingsChange({ quality: v });
    });

    this.menuEl.querySelector('#tb-launch-btn').addEventListener('click', () => {
      this.cb.onLaunchMatch({ ...this.draft });
    });

    this.menuEl.querySelector('#tb-vol-slider').addEventListener('input', (e) => {
      const volume = Number(e.target.value) / 100;
      this.menuEl.querySelector('#tb-vol-read').textContent = `${e.target.value}%`;
      this.save.updateSettings({ volume });
      this.cb.onSettingsChange({ volume });
    });
    this.menuEl.querySelector('#tb-mute-check').addEventListener('change', (e) => {
      const muted = Boolean(e.target.checked);
      this.save.updateSettings({ muted });
      this.cb.onSettingsChange({ muted });
    });
    this.menuEl.querySelector('#tb-fov-slider').addEventListener('input', (e) => {
      const cameraFov = Number(e.target.value);
      this.menuEl.querySelector('#tb-fov-read').textContent = `${cameraFov}°`;
      this.save.updateSettings({ cameraFov });
      this.cb.onSettingsChange({ cameraFov });
    });
    this.menuEl.querySelector('#tb-ballcam-style').addEventListener('change', (e) => {
      const ballCamToggle = Boolean(e.target.checked);
      this.save.updateSettings({ ballCamToggle });
      this.cb.onSettingsChange({ ballCamToggle });
    });
    this.menuEl.querySelector('#tb-telemetry-check').addEventListener('change', (e) => {
      const showTelemetry = Boolean(e.target.checked);
      this.save.updateSettings({ showTelemetry });
      this.cb.onSettingsChange({ showTelemetry });
    });

    this.showPanel('play');
    this._syncModeDisables();
    this._syncSwatches();
    this.root.appendChild(this.menuEl);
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
    this.endEl.querySelector('#tb-end-rematch').addEventListener('click', () => this.cb.onRestart());
    this.endEl.querySelector('#tb-end-menu').addEventListener('click', () => this.cb.onMainMenu());
    this.root.appendChild(this.endEl);
  }

  showPanel(id) {
    this._activePanel = id;
    for (const btn of this.menuEl.querySelectorAll('.tb-nav-btn[data-panel]')) {
      btn.classList.toggle('is-active', btn.dataset.panel === id);
    }
    for (const drawer of this.menuEl.querySelectorAll('.tb-drawer')) {
      drawer.classList.toggle('is-open', drawer.dataset.drawer === id);
    }
    if (id === 'career') this.refreshCareerStats();
  }

  syncSettingsUI() {
    const s = this.save.settings;
    this._setSegValue('mode', this.draft.mode);
    this._setSegValue('difficulty', this.draft.difficulty);
    this._setSegValue('duration', String(this.draft.durationSeconds));
    this._setSegValue('team', this.draft.team);
    this._setSegValue('quality', s.quality);

    this.menuEl.querySelector('#tb-vol-slider').value = String(Math.round(s.volume * 100));
    this.menuEl.querySelector('#tb-vol-read').textContent = `${Math.round(s.volume * 100)}%`;
    this.menuEl.querySelector('#tb-mute-check').checked = Boolean(s.muted);
    this.menuEl.querySelector('#tb-fov-slider').value = String(s.cameraFov);
    this.menuEl.querySelector('#tb-fov-read').textContent = `${s.cameraFov}°`;
    this.menuEl.querySelector('#tb-ballcam-style').checked = Boolean(s.ballCamToggle);
    this.menuEl.querySelector('#tb-telemetry-check').checked = Boolean(s.showTelemetry);

    this.pauseEl.querySelector('#tb-p-qual').textContent = `QUALITY: ${String(s.quality).toUpperCase()}`;
    this.pauseEl.querySelector('#tb-p-mute').textContent = `AUDIO: ${s.muted ? 'OFF' : 'ON'}`;
    this.pauseEl.querySelector('#tb-p-fov').value = String(s.cameraFov);
    this.pauseEl.querySelector('#tb-p-fov-val').textContent = `${s.cameraFov}°`;
    this._syncSwatches();
    this._syncModeDisables();
  }

  refreshCareerStats() {
    const c = this.save.career;
    const grid = this.menuEl.querySelector('#tb-career-grid');
    if (!grid) return;
    grid.innerHTML = [
      ['MATCHES', c.matchesPlayed],
      ['WINS', c.wins],
      ['WIN RATE', `${this.save.getWinRate()}%`],
      ['GOALS', c.goals],
      ['SAVES', c.saves],
      ['FASTEST SHOT', `${c.fastestGoalKmh} km/h`],
    ]
      .map(([k, v]) => `<div class="tb-stat-tile"><div class="tb-stat-v">${v}</div><div class="tb-stat-k">${k}</div></div>`)
      .join('');
  }

  showMatchSummary(summary, playerTeam) {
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

  _wireSeg(name, onPick) {
    const wrap = this.menuEl.querySelector(`[data-seg="${name}"]`);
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
    const wrap = this.menuEl.querySelector(`[data-seg="${name}"]`);
    if (!wrap) return;
    for (const b of wrap.querySelectorAll('button')) {
      b.classList.toggle('is-active', b.dataset.val === val);
    }
  }

  _syncSwatches() {
    for (const sw of this.menuEl.querySelectorAll('.tb-swatch')) {
      sw.classList.toggle('is-active', sw.dataset.val === this.draft.accentId);
    }
  }

  _syncModeDisables() {
    const isFree = this.draft.mode === 'freeplay';
    this.menuEl.querySelector('#tb-field-diff')?.classList.toggle('is-disabled', isFree);
    this.menuEl.querySelector('#tb-field-dur')?.classList.toggle('is-disabled', isFree);
  }
}
