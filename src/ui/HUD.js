/**
 * Minimal technical verification HUD overlay.
 * Kept strictly decoupled from Three.js and Rapier; receives plain data snapshots.
 */
export class HUD {
  constructor(container) {
    if (!container) {
      throw new Error('HUD requires a valid container element.');
    }

    this.container = container;
    this.root = document.createElement('aside');
    this.root.className = 'hud';
    this.root.setAttribute('aria-label', 'TurboBall diagnostics');

    const title = document.createElement('div');
    title.className = 'hud-title';
    title.textContent = 'TURBOBALL — STADIUM';

    this.statusEl = document.createElement('div');
    this.statusEl.className = 'hud-status';
    this.statusEl.textContent = 'Initializing...';

    const list = document.createElement('dl');
    list.className = 'hud-metrics';

    this._fpsValue = this._addMetric(list, 'FPS');
    this._stepsValue = this._addMetric(list, 'Physics Steps');
    this._objectYValue = this._addMetric(list, 'Test Body Y');
    this._objectSpeedValue = this._addMetric(list, 'Test Speed');
    this._bodiesValue = this._addMetric(list, 'Rigid Bodies');
    this._cameraValue = this._addMetric(list, 'Camera');

    const hint = document.createElement('div');
    hint.className = 'hud-hint';
    hint.textContent = 'Drag: orbit · Scroll: zoom · C: chase · G: goal · R: drop';

    this.root.append(title, this.statusEl, list, hint);
    this.container.appendChild(this.root);
  }

  setStatus(text) {
    this.statusEl.textContent = text;
  }

  update({ fps, fixedStepCount, testBodyY, testBodySpeed, bodyCount, cameraMode }) {
    this._fpsValue.textContent = fps.toFixed(0);
    this._stepsValue.textContent = String(fixedStepCount);
    this._objectYValue.textContent = `${testBodyY.toFixed(2)} m`;
    this._objectSpeedValue.textContent = `${testBodySpeed.toFixed(2)} m/s`;
    this._bodiesValue.textContent = String(bodyCount);
    if (cameraMode) {
      this._cameraValue.textContent = cameraMode;
    }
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
