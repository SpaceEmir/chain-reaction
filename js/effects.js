/* Short-lived decoration: particles, shock rings, score numbers and screen shake. */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;
  const MAX_PARTICLES = 700;
  const MAX_RINGS = 60;
  const MAX_NUMBERS = 50;
  const NUMBER_SECONDS = 1.1;
  const SHAKE_PIXELS = 7; // at full strength, which the cap below never reaches
  const SHAKE_CAP = 0.8;
  const SHAKE_DECAY = 1.7; // per second

  class Effects {
    constructor() {
      // Particles are created once and reused, so a big chain makes no garbage.
      this.particles = Array.from({ length: MAX_PARTICLES }, () => (
        { x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 1, size: 1, color: 'blue' }
      ));
      this.particleCount = 0;
      this.rings = [];
      this.numbers = [];
      this.trauma = 0;
      this.time = 0;
      this.density = 1; // lowered when the device cannot keep up
      this.canShake = true;
    }

    clear() {
      this.particleCount = 0;
      this.rings.length = 0;
      this.numbers.length = 0;
      this.trauma = 0;
    }

    burst(x, y, color, count, speed) {
      const wanted = Math.round(count * this.density);
      for (let i = 0; i < wanted && this.particleCount < MAX_PARTICLES; i++) {
        const particle = this.particles[this.particleCount++];
        const angle = Math.random() * TAU;
        const velocity = speed * (0.25 + Math.random() ** 2 * 1.1);
        particle.x = x;
        particle.y = y;
        particle.vx = Math.cos(angle) * velocity;
        particle.vy = Math.sin(angle) * velocity;
        particle.age = 0;
        particle.life = 0.45 + Math.random() * 0.75;
        particle.size = 2.2 + Math.random() * 4;
        particle.color = color;
      }
    }

    /** A thin ring that races outwards and fades */
    ring(x, y, color, radius, life = 0.6) {
      if (this.rings.length >= MAX_RINGS) this.rings.shift();
      this.rings.push({ x, y, color, radius, life, age: 0 });
    }

    number(x, y, text, color, size) {
      if (this.numbers.length >= MAX_NUMBERS) this.numbers.shift();
      this.numbers.push({ x, y, text, color, size, age: 0, life: NUMBER_SECONDS });
    }

    shake(strength) {
      if (this.canShake) this.trauma = Math.min(SHAKE_CAP, this.trauma + strength);
    }

    /** Offset in screen pixels. Squared, so small hits are barely felt. */
    get shakeOffset() {
      const strength = this.trauma ** 2 * SHAKE_PIXELS;
      return {
        x: strength * Math.sin(this.time * 71),
        y: strength * Math.sin(this.time * 89 + 2),
      };
    }

    update(seconds) {
      this.time += seconds;
      this.trauma = Math.max(0, this.trauma - SHAKE_DECAY * seconds);
      const drag = Math.exp(-2.6 * seconds);
      for (let i = this.particleCount - 1; i >= 0; i--) {
        const particle = this.particles[i];
        particle.age += seconds;
        if (particle.age >= particle.life) {
          // Swap with the last live one instead of shifting the whole list.
          this.particles[i] = this.particles[--this.particleCount];
          this.particles[this.particleCount] = particle;
          continue;
        }
        particle.vx *= drag;
        particle.vy *= drag;
        particle.x += particle.vx * seconds;
        particle.y += particle.vy * seconds;
      }
      this.rings = this.rings.filter((ring) => (ring.age += seconds) < ring.life);
      this.numbers = this.numbers.filter((number) => (number.age += seconds) < number.life);
    }
  }

  root.ChainReaction.Effects = Effects;
})(globalThis);
