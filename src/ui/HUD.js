/**
 * Compact arcade scoreboard, telemetry pill & boost gauge HUD.
 * Decoupled from Three.js and Rapier; receives plain data snapshots.
 */
export class HUD {
  constructor(container) {
    if (!container) throw new Error('HUD requires a valid container element.');

    this.container = container;
    this.root = document.createElement('div');
    this.root.className = 'hud-layer';

    const scoreBar = document.createElement('div');
    scoreBar.className = 'scoreboard';

    this._blueScoreEl = document.createElement('span');
    this._blueScoreEl.className = 'score-team score-blue';
    this._blueScoreEl.textContent = '0';

    const titleEl = document.createElement('span');
    titleEl.className = 'score-title';
    titleEl.textContent = 'METRO DOME';

    this._orangeScoreEl = document.createElement('span');
    this._orangeScoreEl.className = 'score-team score-orange';
    this._orangeScoreEl.textContent = '0';

    scoreBar.append(this._blueScoreEl, titleEl, this._orangeScoreEl);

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
    this._surfaceValue = this._addMetric(list, 'Surface');

    const hint = document.createElement('div');
    hint.className = 'hud-hint';
    hint.textContent = 'WASD drive · Shift boost · E jump · Q/Z roll · Space drift · C cam · V ball cam · P quality · M audio · B kick · R reset';

    diag.append(this.statusEl, list, hint);

    const boostWrap = document.createElement('div');
    boostWrap.className = 'boost-meter';
    const boostLabel = document.createElement('div');
    boostLabel.className = 'boost-label';
    boostLabel.textContent = 'BOOST';
    this._boostValue = document.createElement('div');
    this._boostValue.className = 'boost-value';
    this._boostValue.textContent = '45';
    const barTrack = document.createElement('div');
    barTrack.className = 'boost-track';
    this._boostFill = document.createElement('div');
    this._boostFill.className = 'boost-fill';
    barTrack.appendChild(this._boostFill);
    boostWrap.append(boostLabel, this._boostValue, barTrack);

    this.root.append(scoreBar, diag, boostWrap);
    this.container.appendChild(this.root);
  }

  setStatus(text) {
    this.statusEl.textContent = text;
  }

  update({ fps, scores, boost, carSpeed, grounded, cameraMode, qualityLabel, drawCalls }) {
    this._fpsValue.textContent = fps.toFixed(0);
    if (scores) {
      this._blueScoreEl.textContent = String(scores.blue);
      this._orangeScoreEl.textContent = String(scores.orange);
    }
    const clampedBoost = Math.max(0, Math.min(100, Math.round(boost)));
    this._boostValue.textContent = String(clampedBoost);
    this._boostFill.style.width = `${clampedBoost}%`;
    this._speedValue.textContent = `${(carSpeed * 3.6).toFixed(0)} km/h`;
    this._surfaceValue.textContent = grounded ? 'Grounded' : 'Airborne';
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
