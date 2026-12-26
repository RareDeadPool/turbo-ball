import { GAME_STATES } from '../game/GameStateManager.js';
import { MenuSystem } from './MenuSystem.js';

const RING_CIRCUMFERENCE = 2 * Math.PI * 52;

/**
 * Clean broadcast HUD controller paired with MenuSystem:
 * - Default-hidden top-left telemetry (toggle via F3 or Settings)
 * - Top-center scoreboard & live clock (supports OT +0:01 & FREEPLAY)
 * - Top-right fading Event Feed Popups (GOAL!, EPIC SAVE!, SHOT ON GOAL, ASSIST, FIRST TOUCH)
 * - Floating 3D-projected HTML team nameplates above bots ([BOT] VIPER, [BOT] FROST, etc.)
 * - Hold TAB live scoreboard modal
 * - Screen-edge Ball Indicator Arrow when Ball Cam is OFF and ball leaves frame
 * - Freeplay corner hotkeys (R / F / G)
 * - Bottom-left BALL CAM pill + bottom-right circular radial Boost Dial
 */
export class HUDController {
  constructor(container, saveManager, callbacks = {}) {
    if (!container) throw new Error('HUDController requires a valid container element.');
    this.container = container;
    this.save = saveManager;
    this.root = document.createElement('div');
    this.root.className = 'hud-layer state-MAIN_MENU';
    this._callbacks = callbacks;

    this._speedLines = document.createElement('div');
    this._speedLines.className = 'speed-lines';

    // Top-center scoreboard & clock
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
    this._scoreTapBtn = document.createElement('button');
    this._scoreTapBtn.type = 'button';
    this._scoreTapBtn.className = 'score-tab-btn';
    this._scoreTapBtn.title = 'Toggle Scoreboard';
    this._scoreTapBtn.textContent = 'STATS';
    this._scoreTapBtn.addEventListener('click', () => this._callbacks.onToggleScoreboard?.());
    scoreBar.append(this._blueScoreEl, this._clockEl, this._orangeScoreEl, this._scoreTapBtn);

    // Top-left Touch Pause & Fullscreen glass icon buttons (38x38)
    this._matchCtrlBar = document.createElement('div');
    this._matchCtrlBar.className = 'match-ctrl-bar';
    this._pauseBtn = document.createElement('button');
    this._pauseBtn.type = 'button';
    this._pauseBtn.className = 'match-ctrl-btn';
    this._pauseBtn.setAttribute('aria-label', 'Pause Match');
    this._pauseBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
    this._pauseBtn.addEventListener('click', () => this._callbacks.onPauseToggle?.());
    this._fsBtn = document.createElement('button');
    this._fsBtn.type = 'button';
    this._fsBtn.className = 'match-ctrl-btn';
    this._fsBtn.setAttribute('aria-label', 'Toggle Fullscreen');
    this._fsBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15"/></svg>';
    this._fsBtn.addEventListener('click', () => this._callbacks.onRequestFullscreen?.());
    this._matchCtrlBar.append(this._pauseBtn, this._fsBtn);

    // Top-right Touch Stats & Camera Recenter glass icon buttons (matches mobile HUD spec)
    this._matchCtrlRight = document.createElement('div');
    this._matchCtrlRight.className = 'match-ctrl-right';
    this._statsBtn = document.createElement('button');
    this._statsBtn.type = 'button';
    this._statsBtn.className = 'match-ctrl-btn';
    this._statsBtn.setAttribute('aria-label', 'Match Stats');
    this._statsBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="12" width="4" height="8" rx="0.5"/><rect x="10" y="6" width="4" height="14" rx="0.5"/><rect x="16" y="10" width="4" height="10" rx="0.5"/></svg>';
    this._statsBtn.addEventListener('click', () => this._callbacks.onToggleScoreboard?.());
    this._camTopBtn = document.createElement('button');
    this._camTopBtn.type = 'button';
    this._camTopBtn.className = 'match-ctrl-btn is-cyan';
    this._camTopBtn.setAttribute('aria-label', 'Recenter Camera');
    this._camTopBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>';
    this._camTopBtn.addEventListener('click', () => this._callbacks.onRecenter?.());
    this._matchCtrlRight.append(this._statsBtn, this._camTopBtn);

    // Top-right event feed
    this._feedEl = document.createElement('div');
    this._feedEl.className = 'action-feed';

    // Center callout + scorer sub-line
    this._calloutWrap = document.createElement('div');
    this._calloutWrap.className = 'center-callout';
    this._calloutText = document.createElement('div');
    this._calloutSub = document.createElement('div');
    this._calloutSub.className = 'callout-sub';
    this._calloutWrap.append(this._calloutText, this._calloutSub);

    // Debug telemetry box (hidden by default unless F3 or Settings toggle is ON)
    this._diag = document.createElement('aside');
    this._diag.className = 'hud';
    this._diag.classList.toggle('is-visible', Boolean(saveManager?.settings.showTelemetry));
    this.statusEl = document.createElement('div');
    this.statusEl.className = 'hud-status';
    this.statusEl.textContent = 'Ready';
    const list = document.createElement('dl');
    list.className = 'hud-metrics';
    this._fpsValue = this._addMetric(list, 'FPS');
    this._qualityValue = this._addMetric(list, 'Quality');
    this._drawsValue = this._addMetric(list, 'Draws');
    this._speedValue = this._addMetric(list, 'Speed');
    this._stateValue = this._addMetric(list, 'State');
    this._dodgeValue = this._addMetric(list, 'Flip');
    this._diag.append(this.statusEl, list);

    // Freeplay training corner hint
    this._freeplayHint = document.createElement('div');
    this._freeplayHint.className = 'freeplay-hint';
    this._freeplayHint.innerHTML = '<b>R</b> Reset · <b>F</b> Pass to Car · <b>G</b> Set at Goal · <b>∞ Boost</b>';

    // Floating 3D bot nameplates layer
    this._nameplateLayer = document.createElement('div');
    this._nameplateLayer.className = 'nameplate-layer';
    this._nameplates = new Map(); // carId -> DOM node

    // Off-screen ball indicator arrow (shown when Ball Cam OFF & ball outside frame)
    this._ballArrow = document.createElement('div');
    this._ballArrow.className = 'ball-arrow';
    this._ballArrow.innerHTML = '<div class="ball-arrow-tri"></div>';

    // Hold TAB live scoreboard overlay
    this._tabBoard = document.createElement('div');
    this._tabBoard.className = 'tab-scoreboard';
    this._tabBoard.innerHTML = `
      <div class="tb-summary-card tab-card">
        <div class="tb-kicker">LIVE SCOREBOARD</div>
        <table class="tb-stats-table">
          <thead><tr><th>PLAYER</th><th>TEAM</th><th>SCORE</th><th>G</th><th>A</th><th>SV</th><th>SH</th></tr></thead>
          <tbody id="tb-tab-rows"></tbody>
        </table>
      </div>
    `;

    // Bottom-left Mouse POV status badge
    this._ballCamEl = document.createElement('div');
    this._ballCamEl.className = 'ballcam-badge';
    this._ballCamEl.innerHTML =
      '<div class="ballcam-title"><span class="ballcam-dot"></span><span id="tb-cam-label">MOUSE POV</span></div>' +
      '<div class="ballcam-sub" id="tb-cam-sub">CLICK TO LOCK • <b>V</b> RECENTER</div>';
    this._camLabelEl = this._ballCamEl.querySelector('#tb-cam-label');
    this._camSubEl = this._ballCamEl.querySelector('#tb-cam-sub');

    // Bottom-right circular SVG radial Boost Gauge
    this._boostWrap = document.createElement('div');
    this._boostWrap.className = 'boost-dial';
    this._boostWrap.innerHTML =
      '<svg viewBox="0 0 128 128" class="boost-svg" aria-hidden="true">' +
      '<defs>' +
      '<linearGradient id="tbBoostGrad" x1="0%" y1="100%" x2="100%" y2="0%">' +
      '<stop offset="0%" stop-color="#FF5A00"/>' +
      '<stop offset="55%" stop-color="#38BDF8"/>' +
      '<stop offset="100%" stop-color="#E0F2FE"/>' +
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

    this.root.append(
      this._speedLines,
      this._nameplateLayer,
      this._ballArrow,
      scoreBar,
      this._matchCtrlBar,
      this._matchCtrlRight,
      this._feedEl,
      this._calloutWrap,
      this._diag,
      this._freeplayHint,
      this._ballCamEl,
      this._boostWrap,
      this._tabBoard,
    );

    this.menus = new MenuSystem(this.root, saveManager, callbacks);
    this.container.appendChild(this.root);
  }

  setGameState(state, isFreeplay = false) {
    for (const k of Object.values(GAME_STATES)) {
      this.root.classList.toggle(`state-${k}`, k === state);
    }
    this.root.classList.toggle('is-freeplay', Boolean(isFreeplay));
    if (state === GAME_STATES.MAIN_MENU || state === GAME_STATES.GARAGE) {
      this.setCallout('');
      this.clearNameplates();
      this._ballArrow.style.opacity = '0';
      if (state === GAME_STATES.MAIN_MENU) this.menus.refreshCareerStats();
    }
  }

  setTelemetryVisible(visible) {
    this._diag.classList.toggle('is-visible', Boolean(visible));
  }

  setTabBoardVisible(visible, rows = []) {
    this._tabBoard.classList.toggle('is-open', Boolean(visible));
    if (!visible) return;
    const tbody = this._tabBoard.querySelector('#tb-tab-rows');
    const ordered = [...rows].sort((a, b) => (a.team === b.team ? b.score - a.score : a.team === 'blue' ? -1 : 1));
    tbody.innerHTML = ordered
      .map(
        (r) => `<tr class="row-${r.team}">
          <td>${r.name}</td>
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

  setStatus(text) {
    this.statusEl.textContent = text;
  }

  setCallout(text, accent = 'amber', sub = '') {
    this._calloutText.textContent = text;
    this._calloutSub.textContent = sub;
    this._calloutWrap.dataset.accent = accent;
    this._calloutWrap.classList.toggle('visible', Boolean(text));
  }

  pushFeedEvent(label, team = 'amber') {
    const item = document.createElement('div');
    item.className = 'feed-item';
    item.dataset.accent = team;
    item.textContent = label;
    this._feedEl.prepend(item);
    while (this._feedEl.children.length > 4) {
      this._feedEl.removeChild(this._feedEl.lastChild);
    }
    setTimeout(() => {
      item.classList.add('is-fading');
      setTimeout(() => item.remove(), 350);
    }, 3000);
  }

  setSupersonicIntensity(amount = 0) {
    const clamped = Math.max(0, Math.min(1, amount));
    this._speedLines.style.opacity = clamped.toFixed(2);
    this.root.classList.toggle('is-supersonic', clamped > 0.35);
  }

  clearNameplates() {
    for (const el of this._nameplates.values()) el.remove();
    this._nameplates.clear();
  }

  updateNameplates(cars, camera, width, height, tmpVec, localCarId = null, isMultiplayer = false) {
    const activeIds = new Set();
    for (const car of cars) {
      if (isMultiplayer) {
        if (car.id === localCarId) continue;
      } else if (!car.isBot) {
        continue;
      }
      activeIds.add(car.id);
      let el = this._nameplates.get(car.id);
      if (!el) {
        el = document.createElement('div');
        el.className = `bot-nameplate team-${car.team}`;
        el.textContent = car.isBot ? `[BOT] ${car.name}` : car.name;
        this._nameplateLayer.appendChild(el);
        this._nameplates.set(car.id, el);
      }
      tmpVec.copy(car.mesh.position);
      tmpVec.y += 2.35;
      const dist = camera.position.distanceTo(tmpVec);
      tmpVec.project(camera);
      if (tmpVec.z > 1 || tmpVec.z < -1) {
        el.style.opacity = '0';
        continue;
      }
      const x = (tmpVec.x * 0.5 + 0.5) * width;
      const y = (-tmpVec.y * 0.5 + 0.5) * height;
      const scale = Math.max(0.62, Math.min(1.12, 26 / Math.max(10, dist)));
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${scale.toFixed(2)})`;
      el.style.opacity = x < -40 || x > width + 40 || y < -20 || y > height + 20 ? '0' : '0.94';
    }
    for (const [id, el] of this._nameplates.entries()) {
      if (!activeIds.has(id)) {
        el.remove();
        this._nameplates.delete(id);
      }
    }
  }

  updateBallArrow(visible, ballPos, camera, width, height, tmpVec) {
    if (!visible) {
      this._ballArrow.style.opacity = '0';
      return;
    }
    tmpVec.copy(ballPos).project(camera);
    const inFront = tmpVec.z < 1 && tmpVec.z > -1;
    const onScreen = inFront && Math.abs(tmpVec.x) < 0.92 && Math.abs(tmpVec.y) < 0.92;
    if (onScreen) {
      this._ballArrow.style.opacity = '0';
      return;
    }
    let sx = tmpVec.x;
    let sy = tmpVec.y;
    if (!inFront) {
      sx = -sx;
      sy = -sy;
    }
    const ang = Math.atan2(-sy, sx);
    const padX = width * 0.42;
    const padY = height * 0.38;
    const px = width * 0.5 + Math.cos(ang) * padX;
    const py = height * 0.5 + Math.sin(ang) * padY;
    this._ballArrow.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) translate(-50%, -50%) rotate(${(ang * 180) / Math.PI}deg)`;
    this._ballArrow.style.opacity = '0.9';
  }

  update({ fps, scores, clock, overtime, boost, carSpeed, carState, dodgeReady, cameraMode, qualityLabel, drawCalls }) {
    this._fpsValue.textContent = fps.toFixed(0);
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
      const locked = cameraMode.includes('LOCKED');
      this._ballCamEl.classList.toggle('is-ballcam', locked);
      if (this._camSubEl) {
        this._camSubEl.innerHTML = locked
          ? '<b>ESC</b> FREE CURSOR • <b>V</b> RECENTER'
          : 'CLICK ARENA TO LOCK • <b>V</b> RECENTER';
      }
    }
    if (qualityLabel) this._qualityValue.textContent = qualityLabel;
    if (Number.isFinite(drawCalls)) this._drawsValue.textContent = String(drawCalls);
  }

  dispose() {
    this.clearNameplates();
    if (this.root.parentNode === this.container) {
      this.container.removeChild(this.root);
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
