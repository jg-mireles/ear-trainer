// theory/SessionTracker.js
// Tracks per-session drill statistics, first-try accuracy, streaks, and weak items

const STORAGE_KEY = "harmonic_ear_trainer_session_v1";

export class SessionTracker {
  constructor() {
    this.data = this._load();
  }

  _defaultState() {
    return {
      totalFirstTries: 0,
      firstTryCorrect: 0,
      streak: 0,
      bestStreak: 0,
      // Keyed by `${mode}:${itemId}` -> { mode, id, label, attempts, correct }
      items: {},
    };
  }

  _load() {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return this._defaultState();
      const parsed = JSON.parse(raw);
      return {
        ...this._defaultState(),
        ...parsed,
        items: parsed.items || {},
      };
    } catch {
      return this._defaultState();
    }
  }

  _save() {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota or private-browsing restrictions
    }
  }

  /**
   * Records a single attempt for an exercise.
   * Only the first guess on each exercise counts toward first-try accuracy & streak.
   */
  recordAttempt({ mode, itemId, itemLabel, isCorrect, isFirstTry }) {
    if (!isFirstTry) return this.getSummary();

    this.data.totalFirstTries += 1;
    if (isCorrect) {
      this.data.firstTryCorrect += 1;
      this.data.streak += 1;
      if (this.data.streak > this.data.bestStreak) {
        this.data.bestStreak = this.data.streak;
      }
    } else {
      this.data.streak = 0;
    }

    const key = `${mode}:${itemId}`;
    if (!this.data.items[key]) {
      this.data.items[key] = {
        mode,
        id: itemId,
        label: itemLabel,
        attempts: 0,
        correct: 0,
      };
    }

    this.data.items[key].attempts += 1;
    if (isCorrect) {
      this.data.items[key].correct += 1;
    }

    this._save();
    return this.getSummary();
  }

  getSummary() {
    const { totalFirstTries, firstTryCorrect, streak, bestStreak, items } = this.data;
    const accuracy =
      totalFirstTries > 0 ? Math.round((firstTryCorrect / totalFirstTries) * 100) : 0;

    const allItems = Object.values(items).map((entry) => ({
      ...entry,
      accuracy: entry.attempts > 0 ? Math.round((entry.correct / entry.attempts) * 100) : 0,
      misses: entry.attempts - entry.correct,
    }));

    return {
      totalFirstTries,
      firstTryCorrect,
      accuracy,
      streak,
      bestStreak,
      allItems,
    };
  }

  /**
   * Returns up to `limit` item IDs for a given mode ("intervals" or "chords")
   * sorted by lowest accuracy (requiring at least 1 miss).
   */
  getWeakestIds(mode, limit = 3) {
    return this.getSummary()
      .allItems.filter((item) => item.mode === mode && item.misses > 0)
      .sort((a, b) => a.accuracy - b.accuracy || b.misses - a.misses)
      .slice(0, limit)
      .map((item) => item.id);
  }

  reset() {
    this.data = this._defaultState();
    this._save();
    return this.getSummary();
  }
}
