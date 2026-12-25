/**
 * Full TurboBall broadcast game HUD & menus:
 * - Live-stadium Start overlay (Difficulty: Rookie / Pro / Legend, Duration: 1:30 / 3:00 / 5:00)
 * - Top-center scoreboard & clock + quick Pause/Mute buttons
 * - Bold center callouts + goal speed sub-banner (e.g. "104 KM/H")
 * - Top-right live RL-style action feed ("SHOT ON GOAL", "SAVE!", "POWER SHOT!")
 * - Pause overlay (Resume / Restart / Main Menu / Quality / Audio)
 * - Post-match Victory/Defeat summary with Blue vs Orange stats table & Rematch button
 * - Compact F3-collapsible top-left telemetry pill, bottom-left BALL CAM pill, bottom-right SVG radial boost dial
 */
const RING_CIRCUMFERENCE = 2 * Math.PI * 52;

export class HUD {
  constructor(container, callbacks = {}) {
    if (!container) throw new Error('HUD requires a valid container element.');

    this.container = container;
    this.callbacks = {
      onPlay: callbacks.onPlay ?? (() => {}),
      onResume: callbacks.onResume ?? (() => {}),
      onRestart: callbacks.onRestart ?? (() => {}),
      onMainMenu: callbacks.onMainMenu ?? (() => {}),
      onTogglePause: callbacks.onTogglePause ?? (() => {}),
      onToggleMute: callbacks.onToggleMute ?? (() => {}),
      onCycleQuality: callbacks.onCycleQuality ?? (() => {}),
    };

    this._selectedDifficulty = 'pro';
    this._selectedDuration = 180;
    this._diagExpanded = false;

    this.root = document.createElement('div');
    this.root.className = 'hud-layer is-lobby';

    this._speedLines = document.createElement('div');
    this._speedLines.className = 'speed-lines';

    // Top-center broadcast scoreboard & clock
    const scoreBar = document.createElement('div');
    scoreBar.className = 'scoreboard';

    this._blueScoreEl = document.createElement('span');
    this._blueScoreEl.className = 'score-team score-blue';
    this._blueScoreEl.textContent = '0';

    this._clockEl = document.createElement('span');
    this._clockEl.className = 'score-clock';
    this._clockEl.textContent = '3:00';

    this._orangeScoreEl = document.createElement('span');
    this._orangeScoreEl.className = 'score-team score-orange';
    this._orangeScoreEl.textContent = '0';

    scoreBar.append(this._blueScoreEl, this._clockEl, this._orangeScoreEl);

    // Top-right quick buttons + action feed
    const rightStack = document.createElement('div');
    rightStack.className = 'top-right-stack';

    const btnRow = document.createElement('div');
    btnRow.className = 'hud-icon-btns';
    this._muteBtn = document.createElement('button');
    this._muteBtn.className = 'icon-btn';
    this._muteBtn.type = 'button';
    this._muteBtn.textContent = 'SFX ON';
    this._muteBtn.addEventListener('click', () => this.callbacks.onToggleMute());

    this._pauseBtn = document.createElement('button');
    this._pauseBtn.className = 'icon-btn';
    this._pauseBtn.type = 'button';
    this._pauseBtn.textContent = 'PAUSE';
    this._pauseBtn.addEventListener('click', () => this.callbacks.onTogglePause());
    btnRow.append(this._muteBtn, this._pauseBtn);

    this._feedEl = document.createElement('div');
    this._feedEl.className = 'action-feed';
    rightStack.append(btnRow, this._feedEl);

    // Bold center callout + optional goal speed sub-line
    this._calloutWrap = document.createElement('div');
    this._calloutWrap.className = 'center-callout';
    this._calloutText = document.createElement('div');
    this._calloutSub = document.createElement('div');
    this._calloutSub.className = 'callout-sub';
    this._calloutWrap.append(this._calloutText, this._calloutSub);

    // Top-left compact telemetry pill (toggle detailed metrics with F3)
    this._diag = document.createElement('aside');
    this._diag.className = 'hud';
    this._diag.setAttribute('aria-label', 'TurboBall diagnostics');

    this.statusEl = document.createElement('div');
    this.statusEl.className = 'hud-status';
    this.statusEl.textContent = 'Loading...';

    this._diagMini = document.createElement('div');
    this._diagMini.className = 'hud-mini';
    this._diagMini.textContent = '-- FPS · F3 info';

    const list = document.createElement('dl');
    list.className = 'hud-metrics';
    this._fpsValue = this._addMetric(list, 'FPS');
    this._qualityValue = this._addMetric(list, 'Quality');
    this._drawsValue = this._addMetric(list, 'Draws');
    this._speedValue = this._addMetric(list, 'Speed');
    this._stateValue = this._addMetric(list, 'State');
    this._dodgeValue = this._addMetric(list, 'Flip');

    const hint = document.createElement('div');
    hint.className = 'hud-hint';
    hint.textContent = 'WASD drive · Mouse drag/wheel cam · Shift boost · Space x2 flip · Ctrl/X drift · Q/Z roll · C cam · V ball cam · P qual · M mute · Esc pause';

    this._diag.append(this.statusEl, this._diagMini, list, hint);

    // Bottom-left BALL CAM indicator
    this._ballCamEl = document.createElement('div');
    this._ballCamEl.className = 'ballcam-badge';
    this._ballCamEl.innerHTML =
      '<div class="ballcam-title"><span class="ballcam-dot"></span><span id="tb-cam-label">BALL CAM</span></div>' +
      '<div class="ballcam-sub">PRESS <b>V</b> TO TOGGLE</div>';
    this._camLabelEl = this._ballCamEl.querySelector('#tb-cam-label');

    // Bottom-right circular SVG radial Boost Gauge
    this._boostWrap = document.createElement('div');
    this._boostWrap.className = 'boost-dial';
    this._boostWrap.innerHTML =
      '<svg viewBox="0 0 128 128" class="boost-svg" aria-hidden="true">' +
      '<defs>' +
      '<linearGradient id="tbBoostGrad" x1="0%" y1="100%" x2="100%" y2="0%">' +
      '<stop offset="0%" stop-color="#f55d1c"/>' +
      '<stop offset="55%" stop-color="#ffb238"/>' +
      '<stop offset="100%" stop-color="#fff09a"/>' +
      '</linearGradient>' +
      '</defs>' +
      '<circle cx="64" cy="64" r="52" class="boost-ring-bg"/>' +
      '<circle cx="64" cy="64" r="52" class="boost-ring-fill" stroke="url(#tbBoostGrad)"' +
      ` stroke-dasharray="${RING_CIRCUMFERENCE.toFixed(2)}" stroke-dashoffset="${(RING_CIRCUMFERENCE * 0.5).toFixed(2)}"/>` +
      '</svg>' +
      '<div class="boost-dial-center">' +
      '<div class="boost-value">50</div>' +
      '<div class="boost-label">BOOST</div>' +
      '</div>';
    this._boostRingEl = this._boostWrap.querySelector('.boost-ring-fill');
    this._boostValue = this._boostWrap.querySelector('.boost-value');

    // ---------- 1. START / TITLE SCREEN OVERLAY ----------
    this._lobbyEl = document.createElement('div');
    this._lobbyEl.className = 'menu-overlay lobby-overlay';
    this._lobbyEl.innerHTML = `
      <div class="menu-card lobby-card">
        <div class="brand-kicker">GLACIAL DOME · 1v1 ARENA</div>
        <h1 class="brand-title">TURBO<span>BALL</span></h1>
        <div class="menu-group">
          <div class="menu-label">BOT DIFFICULTY</div>
          <div class="pill-row" data-group="difficulty">
            <button type="button" class="pill-btn" data-val="rookie">ROOKIE</button>
            <button type="button" class="pill-btn is-active" data-val="pro">PRO</button>
            <button type="button" class="pill-btn" data-val="legend">LEGEND</button>
          </div>
        </div>
        <div class="menu-group">
          <div class="menu-label">MATCH LENGTH</div>
          <div class="pill-row" data-group="duration">
            <button type="button" class="pill-btn" data-val="90">1:30</button>
            <button type="button" class="pill-btn is-active" data-val="180">3:00</button>
            <button type="button" class="pill-btn" data-val="300">5:00</button>
          </div>
        </div>
        <button type="button" class="cta-btn" id="tb-play-btn">PLAY MATCH</button>
        <div class="lobby-controls">
          <b>WASD</b> Drive · <b>Shift</b> Boost · <b>Space ×2</b> Flip · <b>Ctrl/X</b> Drift · <b>V</b> Ball Cam · <b>Mouse</b> Look
        </div>
      </div>
    `;
    this._wirePills(this._lobbyEl.querySelector('[data-group="difficulty"]'), (val) => {
      this._selectedDifficulty = val;
    });
    this._wirePills(this._lobbyEl.querySelector('[data-group="duration"]'), (val) => {
      this._selectedDuration = Number(val);
      this._clockEl.textContent = `${Math.floor(this._selectedDuration / 60)}:${String(this._selectedDuration % 60).padStart(2, '0')}`;
    });
    this._lobbyEl.querySelector('#tb-play-btn').addEventListener('click', () => {
      this.callbacks.onPlay({
        difficulty: this._selectedDifficulty,
        durationSeconds: this._selectedDuration,
      });
    });

    // ---------- 2. PAUSE MENU OVERLAY ----------
    this._pauseEl = document.createElement('div');
    this._pauseEl.className = 'menu-overlay pause-overlay';
    this._pauseEl.innerHTML = `
      <div class="menu-card">
        <div class="brand-kicker">MATCH PAUSED</div>
        <h2 class="overlay-heading">PAUSED</h2>
        <div class="btn-stack">
          <button type="button" class="cta-btn" id="tb-resume-btn">RESUME</button>
          <button type="button" class="sec-btn" id="tb-restart-btn">RESTART MATCH</button>
          <button type="button" class="sec-btn" id="tb-qual-btn">QUALITY: HIGH</button>
          <button type="button" class="sec-btn" id="tb-menu-btn">MAIN MENU</button>
        </div>
      </div>
    `;
    this._pauseQualBtn = this._pauseEl.querySelector('#tb-qual-btn');
    this._pauseEl.querySelector('#tb-resume-btn').addEventListener('click', () => this.callbacks.onResume());
    this._pauseEl.querySelector('#tb-restart-btn').addEventListener('click', () => this.callbacks.onRestart());
    this._pauseQualBtn.addEventListener('click', () => this.callbacks.onCycleQuality());
    this._pauseEl.querySelector('#tb-menu-btn').addEventListener('click', () => this.callbacks.onMainMenu());

    // ---------- 3. POST-MATCH SUMMARY OVERLAY ----------
    this._endEl = document.createElement('div');
    this._endEl.className = 'menu-overlay end-overlay';
    this._endEl.innerHTML = `
      <div class="menu-card end-card">
        <div class="brand-kicker" id="tb-end-kicker">FINAL RESULT</div>
        <h2 class="overlay-heading" id="tb-end-title">VICTORY!</h2>
        <div class="end-scores">
          <span class="end-team blue">BLUE <b id="tb-end-blue">0</b></span>
          <span class="end-dash">—</span>
          <span class="end-team orange"><b id="tb-end-orange">0</b> ORANGE</span>
        </div>
        <table class="stats-table">
          <thead><tr><th>BLUE</th><th>STAT</th><th>ORANGE</th></tr></thead>
          <tbody>
            <tr><td id="tb-s-bg">0</td><td>GOALS</td><td id="tb-s-og">0</td></tr>
            <tr><td id="tb-s-bsh">0</td><td>SHOTS</td><td id="tb-s-osh">0</td></tr>
            <tr><td id="tb-s-bsv">0</td><td>SAVES</td><td id="tb-s-osv">0</td></tr>
            <tr><td id="tb-s-bb">0</td><td>BOOST</td><td id="tb-s-ob">0</td></tr>
          </tbody>
        </table>
        <div class="btn-row-end">
          <button type="button" class="cta-btn" id="tb-rematch-btn">REMATCH</button>
          <button type="button" class="sec-btn" id="tb-end-menu-btn">MAIN MENU</button>
        </div>
      </div>
    `;
    this._endEl.querySelector('#tb-rematch-btn').addEventListener('click', () => this.callbacks.onRestart());
    this._endEl.querySelector('#tb-end-menu-btn').addEventListener('click', () => this.callbacks.onMainMenu());

    this.root.append(
      this._speedLines,
      scoreBar,
      rightStack,
      this._calloutWrap,
      this._diag,
      this._ballCamEl,
      this._boostWrap,
      this._lobbyEl,
      this._pauseEl,
      this._endEl,
    );
    this.container.appendChild(this.root);
  }

  get selectedSettings() {
    return {
      difficulty: this._selectedDifficulty,
      durationSeconds: this._selectedDuration,
    };
  }

  setScreen(mode) {
    // mode: 'lobby' | 'playing' | 'paused' | 'ended'
    this.root.classList.toggle('is-lobby', mode === 'lobby');
    this.root.classList.toggle('is-paused', mode === 'paused');
    this.root.classList.toggle('is-ended', mode === 'ended');
  }

  toggleDiagnostics() {
    this._diagExpanded = !this._diagExpanded;
    this._diag.classList.toggle('is-expanded', this._diagExpanded);
  }

  setMuted(muted) {
    this._muteBtn.textContent = muted ? 'SFX OFF' : 'SFX ON';
  }

  setStatus(text) {
    this.statusEl.textContent = text;
  }

  setCallout(text, accent = 'amber', sub = '') {
    this._calloutText.textContent = text;
    this._calloutSub.textContent = sub;
    this._calloutWrap.dataset.accent = accent;
    this._calloutWrap.classList.toggle('visible', Boolean(text));
  }

  pushFeedEvent(label, accent = 'amber') {
    const item = document.createElement('div');
    item.className = 'feed-item';
    item.dataset.accent = accent;
    item.textContent = label;
    this._feedEl.prepend(item);
    while (this._feedEl.children.length > 3) {
      this._feedEl.removeChild(this._feedEl.lastChild);
    }
    setTimeout(() => {
      item.classList.add('is-fading');
      setTimeout(() => item.remove(), 350);
    }, 2400);
  }

  showMatchEnd({ winner, scores, stats }) {
    const titleEl = this._endEl.querySelector('#tb-end-title');
    titleEl.textContent = winner === 'blue' ? 'VICTORY!' : 'DEFEAT';
    titleEl.dataset.winner = winner;
    this._endEl.querySelector('#tb-end-blue').textContent = String(scores.blue);
    this._endEl.querySelector('#tb-end-orange').textContent = String(scores.orange);
    if (stats) {
      this._endEl.querySelector('#tb-s-bg').textContent = String(stats.blue.goals);
      this._endEl.querySelector('#tb-s-og').textContent = String(stats.orange.goals);
      this._endEl.querySelector('#tb-s-bsh').textContent = String(stats.blue.shots);
      this._endEl.querySelector('#tb-s-osh').textContent = String(stats.orange.shots);
      this._endEl.querySelector('#tb-s-bsv').textContent = String(stats.blue.saves);
      this._endEl.querySelector('#tb-s-osv').textContent = String(stats.orange.saves);
      this._endEl.querySelector('#tb-s-bb').textContent = String(stats.blue.boostCollected);
      this._endEl.querySelector('#tb-s-ob').textContent = String(stats.orange.boostCollected);
    }
    this.setScreen('ended');
  }

  setSupersonicIntensity(amount = 0) {
    const clamped = Math.max(0, Math.min(1, amount));
    this._speedLines.style.opacity = clamped.toFixed(2);
    this.root.classList.toggle('is-supersonic', clamped > 0.35);
  }

  update({
    fps,
    scores,
    clock,
    overtime,
    boost,
    carSpeed,
    carState,
    dodgeReady,
    cameraMode,
    qualityLabel,
    drawCalls,
  }) {
    this._fpsValue.textContent = fps.toFixed(0);
    this._diagMini.textContent = `${fps.toFixed(0)} FPS · ${qualityLabel ?? ''} · F3 info`;
    if (qualityLabel && this._pauseQualBtn) {
      this._pauseQualBtn.textContent = `QUALITY: ${qualityLabel.toUpperCase()}`;
    }
    if (scores) {
      this._blueScoreEl.textContent = String(scores.blue);
      this._orangeScoreEl.textContent = String(scores.orange);
    }
    if (clock) {
      this._clockEl.textContent = overtime ? `OT ${clock}` : clock;
      this._clockEl.classList.toggle('is-overtime', Boolean(overtime));
    }
    const clampedBoost = Math.max(0, Math.min(100, Math.round(boost)));
    this._boostValue.textContent = String(clampedBoost);
    this._boostRingEl.style.strokeDashoffset = (RING_CIRCUMFERENCE * (1 - clampedBoost / 100)).toFixed(2);

    this._speedValue.textContent = `${(carSpeed * 3.6).toFixed(0)} km/h`;
    if (carState) this._stateValue.textContent = carState.charAt(0).toUpperCase() + carState.slice(1);
    this._dodgeValue.textContent = dodgeReady ? 'Ready' : 'Used';
    if (cameraMode) {
      this._camLabelEl.textContent = cameraMode.toUpperCase();
      this._ballCamEl.classList.toggle('is-ballcam', cameraMode.includes('Ball'));
    }
    if (qualityLabel) this._qualityValue.textContent = qualityLabel;
    if (Number.isFinite(drawCalls)) this._drawsValue.textContent = String(drawCalls);
  }

  dispose() {
    if (this.root.parentNode === this.container) {
      this.container.removeChild(this.root);
    }
  }

  _wirePills(row, onSelect) {
    if (!row) return;
    const buttons = [...row.querySelectorAll('.pill-btn')];
    for (const btn of buttons) {
      btn.addEventListener('click', () => {
        for (const b of buttons) b.classList.toggle('is-active', b === btn);
        onSelect(btn.dataset.val);
      });
    }
  }

  _addMetric(parent, labelText) {
    const dt = document.createElement('dt');
    dt.textContent = labelText;
    const dd = document.createElement('dd');
    dd.textContent = '--';
    parent.append(dt, dd);
    return dd;
  }
}
