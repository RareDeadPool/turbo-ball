/**
 * Rocket League-inspired broadcast scoreboard, clock, center kickoff/goal callout,
 * supersonic speed-lines overlay, compact telemetry pill & boost gauge.
 */
export class HUD {
  constructor(container) {
    if (!container) throw new Error('HUD requires a valid container element.');

    this.container = container;
    this.root = document.createElement('div');
    this.root.className = 'hud-layer';

    // Subtle supersonic radial speed-line vignette (opacity controlled smoothly by car speed!)
    this._speedLines = document.createElement('div');
    this._speedLines.className = 'speed-lines';

    // Top-center broadcast scoreboard & live match clock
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

    // Bold center callout (3 / 2 / 1 / GO! / GOAL! / OVERTIME! / POWER SHOT!)
    this._calloutEl = document.createElement('div');
    this._calloutEl.className = 'center-callout';
    this._calloutEl.textContent = '';

    // Compact top-left telemetry pill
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
    this._cameraValue = this._addMetric(list, 'Camera');
    this._speedValue = this._addMetric(list, 'Speed');
    this._stateValue = this._addMetric(list, 'State');
    this._dodgeValue = this._addMetric(list, 'Flip');

    const hint = document.createElement('div');
    hint.className = 'hud-hint';
    hint.textContent = 'WASD drive · Shift boost · Space x2 flip (+WASD dir) · Ctrl/X drift · Q/Z roll · C cam · V ball cam · P qual · M mute · R restart';

    diag.append(this.statusEl, list, hint);

    // Bottom-right circular-feeling arcade boost meter
    const boostWrap = document.createElement('div');
    boostWrap.className = 'boost-meter';
    const boostLabel = document.createElement('div');
    boostLabel.className = 'boost-label';
    boostLabel.textContent = 'BOOST';
    this._boostValue = document.createElement('div');
    this._boostValue.className = 'boost-value';
    this._boostValue.textContent = '50';
    const barTrack = document.createElement('div');
    barTrack.className = 'boost-track';
    this._boostFill = document.createElement('div');
    this._boostFill.className = 'boost-fill';
    barTrack.appendChild(this._boostFill);
    boostWrap.append(boostLabel, this._boostValue, barTrack);

    this.root.append(this._speedLines, scoreBar, this._calloutEl, diag, boostWrap);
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
    this._boostFill.style.width = `${clampedBoost}%`;
    this._speedValue.textContent = `${(carSpeed * 3.6).toFixed(0)} km/h`;
    if (carState) {
      this._stateValue.textContent = carState.charAt(0).toUpperCase() + carState.slice(1);
    }
    this._dodgeValue.textContent = dodgeReady ? 'Ready' : 'Used';
    if (cameraMode) this._cameraValue.textContent = cameraMode;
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
