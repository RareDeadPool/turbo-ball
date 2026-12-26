/**
 * Persistent localStorage manager for career stats, visual accent theme, and user settings.
 * Degrades cleanly if localStorage is unavailable or contains malformed JSON.
 */
const STORAGE_KEY = 'turboball_save_v1';

export const ACCENT_PRESETS = Object.freeze([
  Object.freeze({ id: 'ice-cyan', label: 'Ice Cyan', hex: '#4ec0ff' }),
  Object.freeze({ id: 'solar-orange', label: 'Solar Orange', hex: '#ffa247' }),
  Object.freeze({ id: 'crimson', label: 'Crimson', hex: '#ff3b5c' }),
  Object.freeze({ id: 'emerald', label: 'Emerald', hex: '#28e08a' }),
  Object.freeze({ id: 'volt-violet', label: 'Volt Violet', hex: '#b46bff' }),
]);

export function createDefaultSave() {
  return {
    version: 1,
    career: {
      matchesPlayed: 0,
      wins: 0,
      losses: 0,
      goals: 0,
      assists: 0,
      saves: 0,
      shots: 0,
      fastestGoalKmh: 0,
    },
    settings: {
      quality: 'high',
      volume: 0.75,
      muted: false,
      cameraFov: 62,
      ballCamToggle: true,
      showTelemetry: false,
      accentId: 'ice-cyan',
      preferredTeam: 'blue',
      lastMode: '1v1',
      lastDifficulty: 'pro',
      lastDuration: 180,
    },
  };
}

function getStorage() {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export class SaveManager {
  constructor() {
    this.data = createDefaultSave();
    this.load();
  }

  load() {
    const store = getStorage();
    if (!store) return this.data;
    try {
      const raw = store.getItem(STORAGE_KEY);
      if (!raw) return this.data;
      const parsed = JSON.parse(raw);
      const defaults = createDefaultSave();
      this.data = {
        version: 1,
        career: { ...defaults.career, ...(parsed?.career ?? {}) },
        settings: { ...defaults.settings, ...(parsed?.settings ?? {}) },
      };
    } catch {
      this.data = createDefaultSave();
    }
    return this.data;
  }

  save() {
    const store = getStorage();
    if (!store) return false;
    try {
      store.setItem(STORAGE_KEY, JSON.stringify(this.data));
      return true;
    } catch {
      return false;
    }
  }

  get settings() {
    return this.data.settings;
  }

  get career() {
    return this.data.career;
  }

  getAccentPreset(id = this.data.settings.accentId) {
    return ACCENT_PRESETS.find((p) => p.id === id) ?? ACCENT_PRESETS[0];
  }

  updateSettings(patch) {
    this.data.settings = { ...this.data.settings, ...patch };
    this.save();
    return this.data.settings;
  }

  recordMatchResult({ won = false, goals = 0, assists = 0, saves = 0, shots = 0, fastestGoalKmh = 0 } = {}) {
    const c = this.data.career;
    c.matchesPlayed += 1;
    if (won) c.wins += 1;
    else c.losses += 1;
    c.goals += goals;
    c.assists += assists;
    c.saves += saves;
    c.shots += shots;
    if (fastestGoalKmh > c.fastestGoalKmh) c.fastestGoalKmh = fastestGoalKmh;
    this.save();
    return { ...c };
  }

  getWinRate() {
    const { matchesPlayed, wins } = this.data.career;
    if (matchesPlayed <= 0) return 0;
    return Math.round((wins / matchesPlayed) * 100);
  }
}
