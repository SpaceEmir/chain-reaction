/* Progress, high scores, statistics and settings, kept in localStorage. */
(function (root) {
  'use strict';

  const { config } = root.ChainReaction;
  const KEY = 'chain-reaction.save';
  const STATS = ['rounds', 'totalOrbs', 'mostOrbs', 'bestDepth'];

  const whole = (value) =>
    (Number.isFinite(value) ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(value))) : 0);
  const asObject = (value) => (value && typeof value === 'object' ? value : {});
  const asArray = (value) => (Array.isArray(value) ? value : []);

  /** The best rounds, highest first. `seconds` only matters in endless mode. */
  function sanitizeScores(list) {
    return asArray(list)
      .map(asObject)
      .map(({ score, orbs, depth, seconds }) => (
        { score: whole(score), orbs: whole(orbs), depth: whole(depth), seconds: whole(seconds) }
      ))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, config.HIGH_SCORES);
  }

  /** Builds a valid save from anything, so damaged data cannot break the game. */
  function sanitize(data) {
    const source = asObject(data);
    const stats = asObject(source.stats);
    const settings = asObject(source.settings);
    const levels = asArray(source.levels);
    return {
      schema: 1,
      levels: config.LEVELS.map((_, index) => {
        const level = asObject(levels[index]);
        return { passed: level.passed === true, best: whole(level.best) };
      }),
      highScores: sanitizeScores(source.highScores), // classic
      endlessScores: sanitizeScores(source.endlessScores),
      stats: Object.fromEntries(STATS.map((name) => [name, whole(stats[name])])),
      settings: {
        sound: settings.sound !== false,
        // null: on, unless the system asks for reduced motion
        shake: typeof settings.shake === 'boolean' ? settings.shake : null,
      },
    };
  }

  class Store {
    constructor(storage) {
      this.storage = storage;
      this.isSaving = Boolean(storage);
      this.state = sanitize(null);
      this.reload();
    }

    /** Reads the latest save, which another tab may have changed. */
    reload() {
      if (!this.isSaving) return;
      try {
        this.state = sanitize(JSON.parse(this.storage.getItem(KEY)));
      } catch (error) {
        this.state = sanitize(null);
      }
    }

    /** Applies `change` to the latest save and writes it. Returns its result. */
    update(change) {
      this.reload();
      const result = change(this.state);
      this.state = sanitize(this.state);
      if (this.storage) {
        try {
          this.storage.setItem(KEY, JSON.stringify(this.state));
          this.isSaving = true;
        } catch (error) {
          this.isSaving = false; // full or blocked: keep playing from memory
        }
      }
      return result;
    }

    /** The first level is always open. Each other one opens when the one before is passed. */
    isUnlocked(index) {
      return index === 0 || Boolean(this.state.levels[index - 1] && this.state.levels[index - 1].passed);
    }

    /** The first level still to pass, or the last one when all are done. */
    get nextLevel() {
      const index = this.state.levels.findIndex((level) => !level.passed);
      return index < 0 ? this.state.levels.length - 1 : index;
    }

    get isAllPassed() {
      return this.state.levels.every((level) => level.passed);
    }

    /**
     * Records a finished round. `game` is a level's index, 'classic' or 'endless'.
     * Returns the best score to beat before this round and whether it was beaten.
     */
    recordRound(game, { score, activated, maxDepth, isWon, seconds = 0 }) {
      return this.update((state) => {
        state.stats.rounds += 1;
        state.stats.totalOrbs += activated;
        // This is a record for a single click, and an endless round has many.
        if (game !== 'endless') state.stats.mostOrbs = Math.max(state.stats.mostOrbs, activated);
        state.stats.bestDepth = Math.max(state.stats.bestDepth, maxDepth);
        let previous;
        if (typeof game === 'string') {
          const list = game === 'endless' ? state.endlessScores : state.highScores;
          previous = list.length ? list[0].score : 0;
          list.push({ score, orbs: activated, depth: maxDepth, seconds }); // sanitize() sorts and trims
        } else {
          const entry = state.levels[game];
          previous = entry.best;
          entry.best = Math.max(entry.best, score);
          entry.passed = entry.passed || isWon;
        }
        return { previous, isBest: score > previous };
      });
    }

    set(name, value) {
      this.update((state) => {
        state.settings[name] = value;
      });
    }
  }

  Object.assign(root.ChainReaction, { Store, SAVE_KEY: KEY });
})(globalThis);
