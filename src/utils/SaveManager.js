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

export const DEFAULT_CAR_LOADOUT = Object.freeze({
  primaryColor: '',
  secondaryColor: '#f4f8fc',
  useGradient: false,
  finish: 'satin',
  livery: 'dual-stripes',
  liveryOpacity: 0.92,
  liveryScale: 1.0,
  wear: 0.35,
  rimStyle: '5spoke',
  rimColor: '#c4ced8',
  caliperColor: '#00E5FF',
  accentColor: '#00E5FF',
  boostThemeId: 'plasma-classic',
  customBoostColor: '',
  sprayDataUrl: '',
  decals: [],
});

export function createDefaultSave() {
  return {
    version: 2,
    career: {
      matchesPlayed: 0,
      wins: 0,
      losses: 0,
      streak: 0,
      bestStreak: 0,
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
      mouseSensitivity: 1.0,
      ballCamToggle: false,
      showTelemetry: false,
      accentId: 'ice-cyan',
      preferredTeam: 'blue',
      lastMode: '1v1',
      lastDifficulty: 'pro',
      lastDuration: 180,
      playerName: 'ADITYA',
      mpServerUrl: '',
      touchControls: 'auto', // 'auto' | 'on' | 'off'
      touchOpacity: 0.9,
      touchScale: 1.0,
    },
    garage: {
      selectedCarId: 'terminator',
      loadouts: {},
      presets: [null, null, null],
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
        version: 2,
        career: { ...defaults.career, ...(parsed?.career ?? {}) },
        settings: { ...defaults.settings, ...(parsed?.settings ?? {}) },
        garage: {
          selectedCarId: parsed?.garage?.selectedCarId ?? defaults.garage.selectedCarId,
          loadouts: parsed?.garage?.loadouts && typeof parsed.garage.loadouts === 'object' ? { ...parsed.garage.loadouts } : {},
          presets: Array.isArray(parsed?.garage?.presets) ? [...parsed.garage.presets.slice(0, 3), null, null, null].slice(0, 3) : [null, null, null],
        },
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
    if (won) {
      c.wins += 1;
      c.streak = (c.streak ?? 0) + 1;
      if (c.streak > (c.bestStreak ?? 0)) c.bestStreak = c.streak;
    } else {
      c.losses += 1;
      c.streak = 0;
    }
    c.goals += goals;
    c.assists += assists;
    c.saves += saves;
    c.shots += shots;
    if (fastestGoalKmh > c.fastestGoalKmh) c.fastestGoalKmh = fastestGoalKmh;
    this.save();
    return { ...c };
  }

  getCareerLevel() {
    const c = this.data.career;
    const xp = c.wins * 120 + c.goals * 35 + c.saves * 25 + c.matchesPlayed * 40;
    return Math.max(1, Math.floor(xp / 250) + 1);
  }

  getTierLabel() {
    const lvl = this.getCareerLevel();
    if (lvl >= 10) return 'ALL-STAR';
    if (lvl >= 4) return 'PRO TIER';
    return 'ROOKIE';
  }

  getWinRate() {
    const { matchesPlayed, wins } = this.data.career;
    if (matchesPlayed <= 0) return 0;
    return Math.round((wins / matchesPlayed) * 100);
  }

  get garage() {
    if (!this.data.garage) this.data.garage = createDefaultSave().garage;
    return this.data.garage;
  }

  get selectedCarId() {
    return this.garage.selectedCarId || 'terminator';
  }

  setSelectedCarId(carId) {
    this.garage.selectedCarId = carId;
    this.save();
    return carId;
  }

  getCarLoadout(carId = this.selectedCarId) {
    const saved = this.garage.loadouts[carId];
    return { ...DEFAULT_CAR_LOADOUT, ...(saved ?? {}) };
  }

  updateCarLoadout(carId, patch) {
    const merged = { ...this.getCarLoadout(carId), ...patch };
    this.garage.loadouts[carId] = merged;
    this.save();
    return merged;
  }

  resetCarLoadout(carId) {
    this.garage.loadouts[carId] = { ...DEFAULT_CAR_LOADOUT };
    this.save();
    return this.getCarLoadout(carId);
  }

  savePreset(slotIndex, carId = this.selectedCarId) {
    if (slotIndex < 0 || slotIndex > 2) return false;
    this.garage.presets[slotIndex] = {
      carId,
      loadout: { ...this.getCarLoadout(carId) },
    };
    return this.save();
  }

  getPreset(slotIndex) {
    if (slotIndex < 0 || slotIndex > 2) return null;
    return this.garage.presets[slotIndex] ?? null;
  }

  loadPreset(slotIndex) {
    const preset = this.getPreset(slotIndex);
    if (!preset?.carId) return null;
    this.garage.selectedCarId = preset.carId;
    this.garage.loadouts[preset.carId] = { ...DEFAULT_CAR_LOADOUT, ...(preset.loadout ?? {}) };
    this.save();
    return { carId: preset.carId, loadout: this.getCarLoadout(preset.carId) };
  }
}
