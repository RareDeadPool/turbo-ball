/**
 * Strict finite state machine governing camera mode, input locks, physics time-scale,
 * and UI visibility across the full TurboBall single-player lifecycle.
 */
export const GAME_STATES = Object.freeze({
  MAIN_MENU: 'MAIN_MENU',
  GARAGE: 'GARAGE',
  PRE_KICKOFF: 'PRE_KICKOFF',
  PLAYING: 'PLAYING',
  GOAL_SCORED: 'GOAL_SCORED',
  OVERTIME: 'OVERTIME',
  MATCH_END: 'MATCH_END',
  PAUSED: 'PAUSED',
});

const ALLOWED_TRANSITIONS = Object.freeze({
  MAIN_MENU: ['PRE_KICKOFF', 'PLAYING', 'GARAGE'],
  GARAGE: ['MAIN_MENU'],
  PRE_KICKOFF: ['PLAYING', 'OVERTIME', 'PAUSED', 'MAIN_MENU'],
  PLAYING: ['GOAL_SCORED', 'OVERTIME', 'MATCH_END', 'PAUSED', 'PRE_KICKOFF', 'MAIN_MENU'],
  GOAL_SCORED: ['PRE_KICKOFF', 'MATCH_END', 'MAIN_MENU'],
  OVERTIME: ['PLAYING', 'GOAL_SCORED', 'MATCH_END', 'PAUSED', 'MAIN_MENU'],
  MATCH_END: ['PRE_KICKOFF', 'PLAYING', 'MAIN_MENU'],
  PAUSED: ['PRE_KICKOFF', 'PLAYING', 'OVERTIME', 'MAIN_MENU'],
});

export class GameStateManager {
  constructor(initialState = GAME_STATES.MAIN_MENU) {
    this._state = initialState;
    this._resumeState = GAME_STATES.PLAYING;
    this._listeners = new Set();
  }

  get state() {
    return this._state;
  }

  get resumeState() {
    return this._resumeState;
  }

  get isDrivingLocked() {
    return (
      this._state === GAME_STATES.MAIN_MENU ||
      this._state === GAME_STATES.PRE_KICKOFF ||
      this._state === GAME_STATES.PAUSED ||
      this._state === GAME_STATES.MATCH_END
    );
  }

  get canPause() {
    return (
      this._state === GAME_STATES.PLAYING ||
      this._state === GAME_STATES.PRE_KICKOFF ||
      this._state === GAME_STATES.OVERTIME
    );
  }

  get isInMatch() {
    return this._state !== GAME_STATES.MAIN_MENU;
  }

  subscribe(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  transition(nextState, payload = null) {
    if (!GAME_STATES[nextState]) {
      throw new Error(`Unknown game state: ${nextState}`);
    }
    if (nextState === this._state) return false;
    const allowed = ALLOWED_TRANSITIONS[this._state] ?? [];
    if (!allowed.includes(nextState)) {
      return false;
    }

    const prevState = this._state;
    if (nextState === GAME_STATES.PAUSED) {
      this._resumeState = prevState;
    }
    this._state = nextState;

    for (const fn of this._listeners) {
      fn({ state: nextState, prevState, payload });
    }
    return true;
  }

  resumeFromPause() {
    if (this._state !== GAME_STATES.PAUSED) return false;
    return this.transition(this._resumeState);
  }
}
