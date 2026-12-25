/**
 * Rocket League-inspired broadcast HUD:
 * - Top-center scoreboard & live clock
 * - Bottom-right SVG circular radial boost dial (Image 3 style)
 * - Bottom-left BALL CAM / CAR CAM pill
 * - Bold center callouts + compact top-left telemetry panel
 */
const RING_CIRCUMFERENCE = 2 * Math.PI * 52; // r = 52 in 128x128 viewBox

export class HUD {
  constructor(container) {
    if (!container) throw new Error('HUD requires a valid container element.');

    this.container = container;
    this.root = document.createElement('div');
    this.root.className = 'hud-layer';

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
    this._clockEl.textContent = '5:00';

    this._orangeScoreEl = document.createElement('span');
    this._orangeScoreEl.className = 'score-team score-orange';
    this._orangeScoreEl.textContent = '0';

    scoreBar.append(this._blueScoreEl, this._clockEl, this._orangeScoreEl);

    // Bold center callout
    this._calloutEl = document.createElement('div');
    this._calloutEl.className = 'center-callout';

    // Top-left compact telemetry pill
    const diag = document.createElement('aside');
    diag.className = 'hud';
    diag.setAttribute('aria-label', 'TurboBall diagnostics');

    this.statusEl = document.createElement('div');
    this.statusEl.className = 'hud-status';
    this.statusEl.textContent = 'Initializing...';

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
    hint.textContent = 'WASD drive · Mouse drag/wheel cam · Shift boost · Space x2 flip · Ctrl/X drift · Q/Z roll · C cam · V ball cam · P qual · M mute · R restart';

    diag.append(this.statusEl, list, hint);

    // Bottom-left BALL CAM indicator (Image 3 style)
    this._ballCamEl = document.createElement('div');
    this._ballCamEl.className = 'ballcam-badge';
    this._ballCamEl.innerHTML =
      '<div class="ballcam-title"><span class="ballcam-dot"></span><span id="tb-cam-label">BALL CAM</span></div>' +
      '<div class="ballcam-sub">PRESS <b>V</b> TO TOGGLE</div>';
    this._camLabelEl = this._ballCamEl.querySelector('#tb-cam-label');

    // Bottom-right circular SVG radial Boost Gauge (Image 3 style)
    const boostWrap = document.createElement('div');
    boostWrap.className = 'boost-dial';
    boostWrap.innerHTML =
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

    this._boostRingEl = boostWrap.querySelector('.boost-ring-fill');
    this._boostValue = boostWrap.querySelector('.boost-value');

    this.root.append(this._speedLines, scoreBar, this._calloutEl, diag, this._ballCamEl, boostWrap);
    this.container.appendChild(this.root);
  }

  setStatus(text) {
    this.statusEl.textContent = text;
  }

  setCallout(text, accent = 'amber') {
    this._calloutEl.textContent = text;
    this._calloutEl.dataset.accent = accent;
    this._calloutEl.classList.toggle('visible', Boolean(text));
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
    const offset = RING_CIRCUMFERENCE * (1 - clampedBoost / 100);
    this._boostRingEl.style.strokeDashoffset = offset.toFixed(2);

    this._speedValue.textContent = `${(carSpeed * 3.6).toFixed(0)} km/h`;
    if (carState) {
      this._stateValue.textContent = carState.charAt(0).toUpperCase() + carState.slice(1);
    }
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

  _addMetric(parent, labelText) {
    const dt = document.createElement('dt');
    dt.textContent = labelText;
    const dd = document.createElement('dd');
    dd.textContent = '--';
    parent.append(dt, dd);
    return dd;
  }
}
