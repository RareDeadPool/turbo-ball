import { isCoarsePointer } from './MobileOptimizer.js';

const PHONE_SVG = `
  <svg class="tb-rot-phone" viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect x="20" y="8" width="24" height="48" rx="4" stroke="currentColor" stroke-width="3" />
    <circle cx="32" cy="49" r="2.2" fill="currentColor" />
    <line x1="27" y1="14" x2="37" y2="14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
  </svg>
`;

/**
 * Handles mobile fullscreen + landscape orientation lock, portrait warning overlay,
 * automatic mid-match pausing on portrait rotation / tab switch, and safe resize triggers.
 */
export class OrientationManager {
  constructor(rootEl, { onForcePause = () => {}, onResizeNeeded = () => {} } = {}) {
    this.root = rootEl;
    this.onForcePause = onForcePause;
    this.onResizeNeeded = onResizeNeeded;
    this._matchActive = false;

    this._buildOverlay();
    this._onResize = this._onResize.bind(this);
    this._onOrientation = this._onOrientation.bind(this);
    this._onVisibility = this._onVisibility.bind(this);

    window.addEventListener('resize', this._onResize, { passive: true });
    window.addEventListener('orientationchange', this._onOrientation, { passive: true });
    document.addEventListener('visibilitychange', this._onVisibility);
    this._checkPortrait();
  }

  _buildOverlay() {
    this.el = document.createElement('div');
    this.el.className = 'tb-rotate-overlay';
    this.el.setAttribute('role', 'alert');
    this.el.innerHTML = `
      <div class="tb-rot-card smoked-glass chamfer-tr">
        ${PHONE_SVG}
        <h2>ROTATE TO LANDSCAPE</h2>
        <p>TURBOBALL IS BUILT FOR FULL-WIDTH LANDSCAPE PLAY. TURN YOUR DEVICE SIDEWAYS TO CONTINUE.</p>
        <button type="button" class="tb-play-cta chamfer-cta cta-sheen tb-rot-btn" id="tb-rot-fs-btn">
          <span>TRY FULLSCREEN</span>
        </button>
      </div>
    `;
    this.el.querySelector('#tb-rot-fs-btn').addEventListener('click', () => {
      this.requestLandscapeFullscreen();
    });
    this.root.appendChild(this.el);
  }

  setMatchActive(active) {
    this._matchActive = Boolean(active);
  }

  isPortrait() {
    return window.innerHeight > window.innerWidth;
  }

  async requestLandscapeFullscreen() {
    try {
      const el = document.documentElement;
      if (!document.fullscreenElement && el.requestFullscreen) {
        await el.requestFullscreen();
      } else if (!document.fullscreenElement && el.webkitRequestFullscreen) {
        el.webkitRequestFullscreen();
      }
    } catch {
      // iOS Safari / desktop may disallow fullscreen without gesture
    }
    try {
      if (screen.orientation?.lock) {
        await screen.orientation.lock('landscape');
      }
    } catch {
      // Safe fallback when orientation lock isn't permitted
    }
    setTimeout(() => this.onResizeNeeded(), 120);
  }

  _checkPortrait() {
    const portrait = this.isPortrait();
    const shouldWarn = portrait && (isCoarsePointer() || window.innerWidth <= 680);
    this.el.classList.toggle('is-visible', shouldWarn);
    if (shouldWarn && this._matchActive) {
      this.onForcePause('portrait');
    }
  }

  _onResize() {
    this._checkPortrait();
  }

  _onOrientation() {
    setTimeout(() => {
      this._checkPortrait();
      this.onResizeNeeded();
    }, 180);
  }

  _onVisibility() {
    if (document.hidden && this._matchActive) {
      this.onForcePause('hidden');
    }
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('orientationchange', this._onOrientation);
    document.removeEventListener('visibilitychange', this._onVisibility);
    this.el?.remove();
  }
}
