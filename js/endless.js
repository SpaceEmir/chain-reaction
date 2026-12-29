/*
 * Endless mode: orbs keep appearing, faster and faster, and a new click is earned at
 * regular intervals. The round ends when the field is full.
 */
(function (root) {
  'use strict';

  const { config, Round, pickTypes } = root.ChainReaction;
  const TYPES = Object.keys(config.TYPES);
  const BATCH = 50; // types are drawn in batches that hold each type's fair share

  class EndlessRound extends Round {
    constructor(aspect, { random, onEvent } = {}) {
      super(aspect, { orbs: config.ENDLESS.orbs, random, onEvent });
      this.seconds = 0; // since the first click
      this.clicks = 1;
      this.recharging = 0; // seconds towards the next click
      this.spawning = 0; // share of the next orb
      this.batch = [];
    }

    /** Orbs on the field that have not been set off */
    get crowd() {
      return this.field.orbs.reduce((sum, orb) => sum + (orb.state === 'idle' ? 1 : 0), 0);
    }

    get canFire() {
      return this.phase !== 'over' && this.clicks > 0;
    }

    get charge() {
      if (this.phase === 'over') return null;
      return this.canFire ? 1 : this.recharging / config.ENDLESS.recharge;
    }

    get spawnRate() {
      const { start, growth } = config.ENDLESS.spawn;
      return start + (growth * this.seconds) / 60;
    }

    fire(x, y) {
      if (!super.fire(x, y)) return false;
      this.clicks -= 1;
      return true;
    }

    stepWaves(seconds) {
      this.seconds += seconds;
      this.recharge(seconds);
      this.spawn(seconds);
      super.stepWaves(seconds);
      // Orbs that are done are dropped, so a long game does not slow down.
      if (this.field.orbs.some((orb) => orb.state === 'spent')) {
        this.field.orbs = this.field.orbs.filter((orb) => orb.state !== 'spent');
      }
    }

    recharge(seconds) {
      const { recharge, maxClicks } = config.ENDLESS;
      if (this.clicks >= maxClicks) return;
      this.recharging += seconds;
      if (this.recharging < recharge - 1e-9) return;
      this.recharging = 0;
      this.clicks += 1;
      this.onEvent({ type: 'click-earned' });
    }

    spawn(seconds) {
      this.spawning += this.spawnRate * seconds;
      while (this.spawning >= 1) {
        this.spawning -= 1;
        if (this.crowd >= config.ENDLESS.limit) continue;
        if (this.batch.length === 0) this.batch = pickTypes(BATCH, TYPES, this.field.random);
        this.field.orbs.push(this.field.createOrb(this.batch.pop()));
      }
    }

    /** A running chain is always allowed to finish, as it may still clear the field. */
    isFinished() {
      return this.waves.length === 0 && this.crowd >= config.ENDLESS.limit;
    }
  }

  root.ChainReaction.EndlessRound = EndlessRound;
})(globalThis);
