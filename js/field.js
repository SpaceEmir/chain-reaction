/* The orbs and how they move. Knows nothing about waves, the page or drawing. */
(function (root) {
  'use strict';

  const { config } = root.ChainReaction;
  const TAU = Math.PI * 2;

  /**
   * Folds a position that has moved past an edge back into [min, max], as if it had
   * bounced on the way. Exact for a step of any length.
   */
  function reflect(position, velocity, min, max) {
    const span = max - min;
    if (span <= 0) return { position: (min + max) / 2, velocity, hit: false };
    if (position >= min && position <= max) return { position, velocity, hit: false };
    const period = span * 2;
    const travelled = (((position - min) % period) + period) % period;
    const returning = travelled > span;
    return {
      position: min + (returning ? period - travelled : travelled),
      velocity: returning ? -velocity : velocity,
      hit: true,
    };
  }

  /** Moves a coordinate to the same relative place after the field changes shape. */
  function remap(position, radius, oldSize, size) {
    const oldSpan = oldSize - radius * 2;
    const share = oldSpan > 0 ? (position - radius) / oldSpan : 0.5;
    return radius + share * Math.max(0, size - radius * 2);
  }

  /**
   * Picks `count` types by weight, in random order. Each type gets its fair share,
   * rounded up or down at random, so no round is flooded with one type by bad luck.
   */
  function pickTypes(count, types, random) {
    const total = types.reduce((sum, type) => sum + config.TYPES[type].weight, 0);
    const offset = random();
    const picked = [];
    let index = 0;
    let limit = config.TYPES[types[0]].weight;
    for (let i = 0; i < count; i++) {
      const mark = ((i + offset) / count) * total;
      while (mark >= limit && index < types.length - 1) limit += config.TYPES[types[++index]].weight;
      picked.push(types[index]);
    }
    for (let i = picked.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [picked[i], picked[j]] = [picked[j], picked[i]];
    }
    return picked;
  }

  class Field {
    /** @param aspect width divided by height */
    constructor(aspect, { orbs, types = Object.keys(config.TYPES), random = Math.random }) {
      this.random = random;
      this.time = 0;
      this.setShape(aspect);
      this.orbs = pickTypes(orbs, types, random).map((type) => this.createOrb(type));
    }

    setShape(aspect) {
      this.width = config.FIELD_SIZE * Math.sqrt(aspect);
      this.height = config.FIELD_SIZE / Math.sqrt(aspect);
    }

    createOrb(type) {
      const between = (min, max) => min + this.random() * (max - min);
      const radius = between(config.RADIUS.min, config.RADIUS.max);
      const speed = between(config.SPEED.min, config.SPEED.max);
      const direction = between(0, TAU);
      return {
        type,
        state: 'idle', // then 'active' while its wave is open, then 'spent'
        depth: 0,
        born: this.time,
        x: between(radius, Math.max(radius, this.width - radius)),
        y: between(radius, Math.max(radius, this.height - radius)),
        vx: Math.cos(direction) * speed,
        vy: Math.sin(direction) * speed,
        speed, // what it returns to after being pulled
        radius,
        angle: between(0, TAU),
        spin: between(0.3, 1.1) * (this.random() < 0.5 ? -1 : 1),
        phase: between(0, TAU),
        flash: 0,
      };
    }

    step(seconds) {
      this.time += seconds;
      for (const orb of this.orbs) {
        if (orb.state !== 'idle') continue;
        this.recoverSpeed(orb, seconds);
        const x = reflect(orb.x + orb.vx * seconds, orb.vx, orb.radius, this.width - orb.radius);
        const y = reflect(orb.y + orb.vy * seconds, orb.vy, orb.radius, this.height - orb.radius);
        orb.x = x.position;
        orb.vx = x.velocity;
        orb.y = y.position;
        orb.vy = y.velocity;
        orb.angle += orb.spin * seconds;
        orb.flash = x.hit || y.hit ? 1 : Math.max(0, orb.flash - seconds / config.FLASH_SECONDS);
      }
    }

    /** Eases an orb that was pulled back to its own speed. */
    recoverSpeed(orb, seconds) {
      const speed = Math.hypot(orb.vx, orb.vy);
      const difference = orb.speed - speed;
      if (Math.abs(difference) < 1e-6 || speed < 1e-6) return;
      const change = (speed + difference * (1 - Math.exp(-config.PULL.recovery * seconds))) / speed;
      orb.vx *= change;
      orb.vy *= change;
    }

    /** Accelerates an orb towards a point, more strongly the closer it is. */
    pull(orb, x, y, seconds) {
      const dx = x - orb.x;
      const dy = y - orb.y;
      const distance = Math.hypot(dx, dy);
      const { range, strength, maxSpeed } = config.PULL;
      if (distance >= range || distance < 1e-6) return;
      const force = (strength * (1 - (distance / range) ** 2) * seconds) / distance;
      orb.vx += dx * force;
      orb.vy += dy * force;
      const speed = Math.hypot(orb.vx, orb.vy);
      if (speed > maxSpeed) {
        orb.vx *= maxSpeed / speed;
        orb.vy *= maxSpeed / speed;
      }
    }

    /** Fits the same orbs into a new shape, keeping their layout and headings. */
    resize(aspect) {
      const { width, height } = this;
      this.setShape(aspect);
      for (const orb of this.orbs) {
        orb.x = remap(orb.x, orb.radius, width, this.width);
        orb.y = remap(orb.y, orb.radius, height, this.height);
      }
    }
  }

  Object.assign(root.ChainReaction, { Field, reflect, pickTypes });
})(globalThis);
