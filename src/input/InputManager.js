/**
 * Centralized keyboard input manager with action bindings and per-frame edge states.
 * Resets held keys on window blur or tab visibility loss so inputs never get stuck.
 */
export class InputManager {
  constructor({ bindings = {}, target = window } = {}) {
    this.target = target;
    this.bindings = new Map(Object.entries(bindings));

    this._pressedCodes = new Set();
    this._justPressedCodes = new Set();
    this._justReleasedCodes = new Set();

    this._handleKeyDown = this._handleKeyDown.bind(this);
    this._handleKeyUp = this._handleKeyUp.bind(this);
    this._handleBlur = this._handleBlur.bind(this);
    this._handleVisibilityChange = this._handleVisibilityChange.bind(this);

    this.target.addEventListener('keydown', this._handleKeyDown);
    this.target.addEventListener('keyup', this._handleKeyUp);
    window.addEventListener('blur', this._handleBlur);
    document.addEventListener('visibilitychange', this._handleVisibilityChange);
  }

  isCodeDown(code) {
    return this._pressedCodes.has(code);
  }

  isActionDown(action) {
    const codes = this.bindings.get(action);
    if (!codes) {
      return false;
    }
    return codes.some((code) => this._pressedCodes.has(code));
  }

  wasActionJustPressed(action) {
    const codes = this.bindings.get(action);
    if (!codes) {
      return false;
    }
    return codes.some((code) => this._justPressedCodes.has(code));
  }

  wasActionJustReleased(action) {
    const codes = this.bindings.get(action);
    if (!codes) {
      return false;
    }
    return codes.some((code) => this._justReleasedCodes.has(code));
  }

  getSnapshot() {
    const actions = {};
    for (const [action] of this.bindings) {
      actions[action] = this.isActionDown(action);
    }
    return actions;
  }

  clearTransitions() {
    this._justPressedCodes.clear();
    this._justReleasedCodes.clear();
  }

  reset() {
    this._pressedCodes.clear();
    this._justPressedCodes.clear();
    this._justReleasedCodes.clear();
  }

  dispose() {
    this.target.removeEventListener('keydown', this._handleKeyDown);
    this.target.removeEventListener('keyup', this._handleKeyUp);
    window.removeEventListener('blur', this._handleBlur);
    document.removeEventListener('visibilitychange', this._handleVisibilityChange);
    this.reset();
  }

  _isEditableTarget(eventTarget) {
    if (!eventTarget || typeof eventTarget.tagName !== 'string') {
      return false;
    }
    const tag = eventTarget.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || eventTarget.isContentEditable;
  }

  _handleKeyDown(event) {
    if (this._isEditableTarget(event.target)) {
      return;
    }
    if (
      event.code === 'Space' ||
      event.code === 'Tab' ||
      event.code === 'ArrowUp' ||
      event.code === 'ArrowDown' ||
      event.code === 'ArrowLeft' ||
      event.code === 'ArrowRight'
    ) {
      event.preventDefault();
    }
    if (!event.repeat && !this._pressedCodes.has(event.code)) {
      this._justPressedCodes.add(event.code);
    }
    this._pressedCodes.add(event.code);
  }

  _handleKeyUp(event) {
    if (this._pressedCodes.has(event.code)) {
      this._pressedCodes.delete(event.code);
      this._justReleasedCodes.add(event.code);
    }
  }

  _handleBlur() {
    this.reset();
  }

  _handleVisibilityChange() {
    if (document.hidden) {
      this.reset();
    }
  }
}
