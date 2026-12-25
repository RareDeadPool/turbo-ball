/**
 * Observes viewport / container size changes and notifies subscribed systems
 * (renderer, camera, UI) with current dimensions and pixel ratio.
 */
export class ResizeManager {
  constructor(container, { maxPixelRatio = 2 } = {}) {
    if (!container) {
      throw new Error('ResizeManager requires a valid container element.');
    }

    this.container = container;
    this.maxPixelRatio = maxPixelRatio;
    this._listeners = new Set();
    this._size = this._measure();
    this._observer = null;

    this._handleResize = this._handleResize.bind(this);
    window.addEventListener('resize', this._handleResize);

    if (typeof ResizeObserver !== 'undefined') {
      this._observer = new ResizeObserver(this._handleResize);
      this._observer.observe(this.container);
    }
  }

  get size() {
    return { ...this._size };
  }

  subscribe(listener, { immediate = true } = {}) {
    this._listeners.add(listener);
    if (immediate) {
      listener(this.size);
    }

    return () => {
      this._listeners.delete(listener);
    };
  }

  forceUpdate() {
    this._handleResize();
  }

  dispose() {
    window.removeEventListener('resize', this._handleResize);
    if (this._observer) {
      this._observer.disconnect();
      this._observer = null;
    }
    this._listeners.clear();
  }

  _measure() {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    const pixelRatio = Math.min(window.devicePixelRatio || 1, this.maxPixelRatio);

    return {
      width,
      height,
      aspect: width / height,
      pixelRatio,
    };
  }

  _handleResize() {
    const next = this._measure();
    const changed =
      next.width !== this._size.width ||
      next.height !== this._size.height ||
      next.pixelRatio !== this._size.pixelRatio;

    if (!changed) {
      return;
    }

    this._size = next;
    for (const listener of this._listeners) {
      listener(this.size);
    }
  }
}
