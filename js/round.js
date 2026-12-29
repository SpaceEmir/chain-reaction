/* The rules of one round: a single click, the waves it sets off, and the score. */
(function (root) {
  'use strict';

  const { config, Field } = root.ChainReaction;
  const TAU = Math.PI * 2;

  const easeOut = (t) => 1 - (1 - t) ** 3;
  const easeIn = (t) => t ** 3;

  /** How wide a wave is at a given age: it expands, holds, then contracts to nothing. */
  function waveRadius(wave, age = wave.age) {
    const { expand, contract } = config.WAVE;
    if (age <= 0) return 0;
    if (age < expand) return wave.peak * easeOut(age / expand);
    const closing = age - expand - wave.hold;
    if (closing <= 0) return wave.peak;
    return closing < contract ? wave.peak * (1 - easeIn(closing / contract)) : 0;
  }

  class Round {
    /**
     * @param options.target orbs needed to win, or 0 in classic mode
     * @param options.onEvent called with { type: 'wave' | 'activate' | 'end', ... }
     */
    constructor(aspect, { orbs, types, target = 0, random, onEvent = () => {} }) {
      this.field = new Field(aspect, { orbs, types, random });
      this.target = target;
      this.onEvent = onEvent;
      this.phase = 'ready'; // then 'running' after the click, then 'over'
      this.waves = [];
      this.score = 0;
      this.activated = 0;
      this.maxDepth = 0;
      this.leftover = 0; // time not yet simulated
      this.clickedAt = 0; // field time of the latest click
    }

    get activeWaves() {
      return this.waves.length;
    }

    get isWon() {
      return this.target > 0 && this.activated >= this.target;
    }

    /** A round has one click. Endless mode has its own rule. */
    get canFire() {
      return this.phase === 'ready';
    }

    /** How far the next click has charged, from 0 to 1, or null if there is none to come */
    get charge() {
      return this.canFire ? 1 : null;
    }

    /** Releases the player's wave. Returns false if there is no click left. */
    fire(x, y) {
      if (!this.canFire) return false;
      if (!(x >= 0 && x <= this.field.width && y >= 0 && y <= this.field.height)) return false;
      this.phase = 'running';
      this.clickedAt = this.field.time;
      this.addWave({ x, y, depth: 0, source: 'click', clickedAt: this.clickedAt });
      return true;
    }

    addWave({ x, y, depth, source, clickedAt, orb = null, size = 1 }) {
      const type = orb ? orb.type : null;
      const traits = orb && source === 'orb' ? config.TYPES[type] : { radius: 1, hold: 1 };
      const wave = {
        x, y, depth, source, orb, type,
        clickedAt, // when the click that started this chain was made
        peak: config.WAVE.radius * traits.radius * size,
        hold: config.WAVE.hold * traits.hold,
        pulls: Boolean(traits.pull),
        willSplit: Boolean(traits.split),
        age: 0,
        radius: 0,
      };
      this.waves.push(wave);
      this.onEvent({ type: 'wave', wave });
    }

    /** Runs the round for any length of time, in fixed steps. */
    advance(seconds) {
      this.leftover += seconds;
      while (this.leftover >= config.STEP_SECONDS - 1e-9) {
        this.leftover -= config.STEP_SECONDS;
        this.step(config.STEP_SECONDS);
      }
      this.leftover = Math.max(0, this.leftover);
    }

    step(seconds) {
      this.field.step(seconds);
      if (this.phase !== 'running') return;
      this.stepWaves(seconds);
      if (!this.isFinished()) return;
      this.phase = 'over';
      this.onEvent({ type: 'end' });
    }

    isFinished() {
      return this.waves.length === 0;
    }

    stepWaves(seconds) {
      // Waves born during this step wait for the next one, so a step always ends.
      const waves = this.waves.slice();
      for (const wave of waves) {
        wave.age += seconds;
        wave.radius = waveRadius(wave);
        if (wave.pulls) this.pullOrbs(wave, seconds);
        if (wave.willSplit && wave.age >= config.WAVE.expand) this.split(wave);
      }
      for (const wave of waves) this.touchOrbs(wave);

      this.waves = this.waves.filter((wave) => {
        const isOpen = wave.age < config.WAVE.expand + wave.hold + config.WAVE.contract;
        if (!isOpen && wave.source === 'orb') wave.orb.state = 'spent';
        return isOpen;
      });
    }

    pullOrbs(wave, seconds) {
      for (const orb of this.field.orbs) {
        if (orb.state === 'idle') this.field.pull(orb, wave.x, wave.y, seconds);
      }
    }

    /** The small waves belong to the white orb, so they share its depth and never split. */
    split(wave) {
      wave.willSplit = false;
      const { count, radius, distance } = config.SPLIT;
      const { width, height } = this.field;
      for (let i = 0; i < count; i++) {
        const angle = wave.orb.angle + (i / count) * TAU;
        this.addWave({
          x: Math.min(width, Math.max(0, wave.x + Math.cos(angle) * wave.peak * distance)),
          y: Math.min(height, Math.max(0, wave.y + Math.sin(angle) * wave.peak * distance)),
          depth: wave.depth,
          source: 'split',
          clickedAt: wave.clickedAt,
          orb: wave.orb,
          size: radius,
        });
      }
    }

    /**
     * A chain only sets off orbs that were there when it was started. Otherwise a chain
     * could live on new orbs forever in endless mode.
     */
    isShielded(orb, clickedAt = this.clickedAt) {
      return this.waves.length > 0 && orb.born > clickedAt;
    }

    touchOrbs(wave) {
      if (wave.radius <= 0) return;
      for (const orb of this.field.orbs) {
        if (orb.state !== 'idle' || this.isShielded(orb, wave.clickedAt)) continue;
        const dx = orb.x - wave.x;
        const dy = orb.y - wave.y;
        const reach = wave.radius + orb.radius;
        if (dx * dx + dy * dy <= reach * reach) this.activate(orb, wave.depth + 1, wave.clickedAt);
      }
    }

    /** An orb leaves 'idle' for good here, so it can never be set off twice. */
    activate(orb, depth, clickedAt) {
      if (orb.state !== 'idle') return;
      orb.state = 'active';
      orb.depth = depth;
      orb.vx = 0;
      orb.vy = 0;
      const points = config.POINTS * depth * config.TYPES[orb.type].multiplier;
      const wasWon = this.isWon;
      this.score += points;
      this.activated += 1;
      this.maxDepth = Math.max(this.maxDepth, depth);
      this.onEvent({ type: 'activate', orb, points, depth, justWon: !wasWon && this.isWon });
      this.addWave({ x: orb.x, y: orb.y, depth, source: 'orb', clickedAt, orb });
    }

    resize(aspect) {
      const { width, height } = this.field;
      this.field.resize(aspect);
      for (const wave of this.waves) {
        const anchor = wave.source === 'orb' ? wave.orb : null;
        wave.x = anchor ? anchor.x : (wave.x / width) * this.field.width;
        wave.y = anchor ? anchor.y : (wave.y / height) * this.field.height;
      }
    }
  }

  Object.assign(root.ChainReaction, { Round, waveRadius });
})(globalThis);
