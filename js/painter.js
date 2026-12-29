/*
 * Draws the round. Every glow is generated here once as a sprite, and a frame only
 * places sprites. Blurs and gradients are never computed while playing, which is what
 * keeps the frame rate up when dozens of waves are open.
 */
(function (root) {
  'use strict';

  const { config, waveRadius } = root.ChainReaction;
  const TAU = Math.PI * 2;
  const ORB_SPRITE = 256;
  const ORB_REACH = 2; // half the orb sprite, in orb radii
  const HALO_SPRITE = 192;
  const HALO_REACH = 4.4;
  const WAVE_SPRITE = 512;
  const WAVE_EDGE = 0.8; // where the ring sits, as a share of half the sprite
  const SPARK_SPRITE = 32;
  const DUST_AREA = 9000; // one speck of dust per this many square pixels
  const DUST_LIMIT = 900;
  const SHAKE_MARGIN = 10; // extra backdrop, so shaking never shows an edge
  const APPEAR_SECONDS = 0.5;
  const SHIELDED_ALPHA = 0.35; // orbs that sit out the running chain
  const TEXT_CACHE_LIMIT = 160;
  const FONT = '"Avenir Next", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

  function createLayer(width, height = width) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    return { canvas, context: canvas.getContext('2d') };
  }

  /** '#rrggbb' and an opacity from 0 to 1 */
  const fade = (hex, alpha) => hex + Math.round(alpha * 255).toString(16).padStart(2, '0');

  function radial(context, x, y, radius, stops) {
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    for (const [offset, color] of stops) gradient.addColorStop(offset, color);
    return gradient;
  }

  function glowSprite(size, stops) {
    const { canvas, context } = createLayer(size);
    const middle = size / 2;
    context.fillStyle = radial(context, middle, middle, middle, stops);
    context.fillRect(0, 0, size, size);
    return canvas;
  }

  const haloSprite = ({ deep, base }) => glowSprite(HALO_SPRITE, [
    [0, fade(base, 0.95)], [0.2, fade(base, 0.6)], [0.32, fade(deep, 0.34)],
    [0.5, fade(deep, 0.15)], [0.75, fade(deep, 0.04)], [1, fade(deep, 0)],
  ]);

  const sparkSprite = ({ base, hot }) => glowSprite(SPARK_SPRITE, [
    [0, '#ffffff'], [0.22, hot], [0.45, fade(base, 0.55)], [1, fade(base, 0)],
  ]);

  /** A faint pool of light that brightens towards a crisp ring */
  const waveSprite = ({ deep, base, hot }) => glowSprite(WAVE_SPRITE, [
    [0, fade(deep, 0.1)],
    [WAVE_EDGE * 0.6, fade(deep, 0.13)],
    [WAVE_EDGE * 0.9, fade(deep, 0.3)],
    [WAVE_EDGE - 0.022, fade(base, 0.55)],
    [WAVE_EDGE - 0.008, fade(base, 0.95)],
    [WAVE_EDGE - 0.004, fade(hot, 0.85)],
    [WAVE_EDGE, fade(base, 0.95)],
    [WAVE_EDGE + 0.016, fade(base, 0.5)],
    [WAVE_EDGE + 0.07, fade(deep, 0.2)],
    [1, fade(deep, 0)],
  ]);

  const ringSprite = ({ base, hot }) => glowSprite(WAVE_SPRITE, [
    [0, fade(base, 0)],
    [WAVE_EDGE - 0.12, fade(base, 0)],
    [WAVE_EDGE - 0.02, fade(base, 0.4)],
    [WAVE_EDGE, hot],
    [WAVE_EDGE + 0.02, fade(base, 0.4)],
    [WAVE_EDGE + 0.12, fade(base, 0)],
    [1, fade(base, 0)],
  ]);

  /** Uneven bright arcs that turn slowly just inside a wave's ring */
  function arcSprite({ base }) {
    const { canvas, context } = createLayer(WAVE_SPRITE);
    const middle = WAVE_SPRITE / 2;
    context.translate(middle, middle);
    context.lineCap = 'round';
    context.shadowColor = base;
    context.shadowBlur = 12;
    context.strokeStyle = base;
    for (const [share, start, length, width, alpha] of [
      [0.9, 0, 0.9, 3, 0.75], [0.9, 2.3, 0.5, 3, 0.6], [0.9, 4, 1.2, 3, 0.7],
      [0.8, 0.9, 0.7, 2, 0.4], [0.8, 3.2, 1.1, 2, 0.4], [0.68, 5, 0.6, 2, 0.25], [0.68, 1.8, 0.8, 2, 0.25],
    ]) {
      context.globalAlpha = alpha;
      context.lineWidth = width;
      context.beginPath();
      context.arc(0, 0, middle * WAVE_EDGE * share, start, start + length);
      context.stroke();
    }
    return canvas;
  }

  /*
   * Each type also has its own outline, so types can be told apart without color.
   * `r` is the orb's radius in the sprite.
   */
  const MARKS = {
    blue() {},
    red(context, r) { // a second, wider ring
      context.lineWidth = r * 0.13;
      context.beginPath();
      context.arc(0, 0, r * 1.5, 0, TAU);
      context.stroke();
    },
    green(context, r) { // a clock-like ring of dashes
      context.lineWidth = r * 0.2;
      context.setLineDash([r * 0.42, r * 0.5]);
      context.beginPath();
      context.arc(0, 0, r * 1.46, 0, TAU);
      context.stroke();
    },
    purple(context, r) { // arms spiralling inwards
      context.lineWidth = r * 0.17;
      for (let arm = 0; arm < 3; arm++) {
        context.beginPath();
        for (let i = 0; i <= 16; i++) {
          const angle = (arm / 3) * TAU + (i / 16) * 1.9;
          const distance = r * (1.75 - (i / 16) * 0.72);
          context.lineTo(Math.cos(angle) * distance, Math.sin(angle) * distance);
        }
        context.stroke();
      }
    },
    gold(context, r) { // a four-pointed star
      context.beginPath();
      for (let i = 0; i < 8; i++) {
        const distance = i % 2 ? r * 0.62 : r * 1.85;
        context.lineTo(Math.cos((i / 8) * TAU) * distance, Math.sin((i / 8) * TAU) * distance);
      }
      context.closePath();
      context.fill();
    },
    white(context, r) { // three small companions
      for (let i = 0; i < 3; i++) {
        context.beginPath();
        context.arc(Math.cos((i / 3) * TAU) * r * 1.55, Math.sin((i / 3) * TAU) * r * 1.55, r * 0.24, 0, TAU);
        context.fill();
      }
    },
  };

  function orbSprite(type) {
    const { deep, base, hot } = config.TYPES[type];
    const { canvas, context } = createLayer(ORB_SPRITE);
    const middle = ORB_SPRITE / 2;
    const r = middle / ORB_REACH;
    const circle = (fill, size) => {
      context.fillStyle = fill;
      context.beginPath();
      context.arc(0, 0, size, 0, TAU);
      context.fill();
    };
    context.translate(middle, middle);

    context.save();
    context.shadowColor = base;
    context.shadowBlur = 10;
    context.lineCap = 'round';
    context.strokeStyle = base;
    context.fillStyle = base;
    MARKS[type](context, r);
    context.restore();

    circle(radial(context, 0, 0, r * 1.12, [
      [0, hot], [0.35, base], [0.66, fade(deep, 0.92)], [0.82, fade(base, 0.85)], [1, fade(base, 0)],
    ]), r * 1.12);
    circle(radial(context, 0, 0, r * 0.65, [
      [0, '#ffffff'], [0.4, fade(hot, 0.95)], [1, fade(hot, 0)],
    ]), r * 0.65);
    return canvas;
  }

  const mapValues = (object, make) =>
    Object.fromEntries(Object.entries(object).map(([key, value]) => [key, make(value, key)]));

  class Painter {
    constructor(canvas) {
      this.canvas = canvas;
      this.context = canvas.getContext('2d', { alpha: false });
      this.palettes = { ...config.TYPES, click: config.CLICK };
      this.halos = mapValues(config.TYPES, haloSprite);
      this.orbs = mapValues(config.TYPES, (_, type) => orbSprite(type));
      this.sparks = mapValues(this.palettes, sparkSprite);
      this.waves = mapValues(this.palettes, waveSprite);
      this.rings = mapValues(this.palettes, ringSprite);
      this.arcs = mapValues(this.palettes, arcSprite);
      this.texts = new Map();
      // Kept as shares of the screen, so the dust does not jump about while resizing.
      this.dust = Array.from({ length: DUST_LIMIT }, () => ({
        x: Math.random(),
        y: Math.random(),
        size: 0.4 + Math.random() * 0.7,
        alpha: 0.06 + Math.random() * 0.22,
      }));
      this.isCalm = false; // true stops the pulsing and the edge flashes
      this.isSimple = false; // true leaves out the finest details on slow devices
    }

    resize(width, height, pixelRatio) {
      this.width = width;
      this.height = height;
      this.pixelRatio = pixelRatio;
      this.canvas.width = Math.round(width * pixelRatio);
      this.canvas.height = Math.round(height * pixelRatio);
      this.backdrop = this.createBackdrop();
      this.texts.clear();
    }

    createBackdrop() {
      const width = this.width + SHAKE_MARGIN * 2;
      const height = this.height + SHAKE_MARGIN * 2;
      const { canvas, context } = createLayer(width * this.pixelRatio, height * this.pixelRatio);
      context.scale(canvas.width / width, canvas.height / height);
      context.fillStyle = radial(context, width / 2, height * 0.45, Math.hypot(width, height) * 0.6, [
        [0, '#111a28'], [0.55, '#0a0f18'], [1, '#06080d'],
      ]);
      context.fillRect(0, 0, width, height);
      context.fillStyle = '#b9cdea';
      for (const speck of this.dust.slice(0, Math.round((width * height) / DUST_AREA))) {
        context.globalAlpha = speck.alpha;
        context.beginPath();
        context.arc(speck.x * width, speck.y * height, speck.size, 0, TAU);
        context.fill();
      }
      return canvas;
    }

    /** Places a sprite in field units, centered, with an optional turn. */
    place(sprite, x, y, reach, alpha, angle = 0) {
      const { context, zoom, shiftX, shiftY } = this;
      const cos = Math.cos(angle) * zoom;
      const sin = Math.sin(angle) * zoom;
      context.globalAlpha = alpha;
      context.setTransform(cos, sin, -sin, cos, x * zoom + shiftX, y * zoom + shiftY);
      context.drawImage(sprite, -reach, -reach, reach * 2, reach * 2);
    }

    /** @param aim where the player is about to release the wave, or null */
    draw(round, effects, aim = null) {
      const { context, canvas } = this;
      const { field, leftover } = round;
      const shake = effects.shakeOffset;
      this.zoom = canvas.width / field.width;
      this.shiftX = shake.x * this.pixelRatio;
      this.shiftY = shake.y * this.pixelRatio;

      context.globalCompositeOperation = 'source-over';
      context.globalAlpha = 1;
      context.setTransform(1, 0, 0, 1, this.shiftX, this.shiftY);
      context.drawImage(this.backdrop, -SHAKE_MARGIN * this.pixelRatio, -SHAKE_MARGIN * this.pixelRatio);

      // Light adds up. With many waves each one is dimmed, so they never wash out to white.
      context.globalCompositeOperation = 'lighter';
      const share = Math.max(0.42, Math.min(1, Math.sqrt(10 / Math.max(1, round.waves.length))));
      for (const wave of round.waves) {
        const radius = waveRadius(wave, wave.age + leftover);
        if (radius < 0.5) continue;
        const color = wave.source === 'click' ? 'click' : wave.type;
        const alpha = share * Math.min(1, 0.35 + 0.65 * (radius / wave.peak));
        this.place(this.waves[color], wave.x, wave.y, radius / WAVE_EDGE, alpha);
        if (!this.isSimple) this.place(this.arcs[color], wave.x, wave.y, radius / WAVE_EDGE, alpha * 0.8, wave.age * 1.1);
      }
      for (const ring of effects.rings) {
        const progress = ring.age / ring.life;
        const reach = ring.radius * (1 - (1 - progress) ** 3);
        this.place(this.rings[ring.color], ring.x, ring.y, reach / WAVE_EDGE, (1 - progress) ** 2 * share);
      }

      const idle = [];
      for (const orb of field.orbs) {
        if (orb.state !== 'idle') continue;
        // Moves the orb on by the time not simulated yet, for even motion on any display.
        const x = Math.min(field.width - orb.radius, Math.max(orb.radius, orb.x + orb.vx * leftover));
        const y = Math.min(field.height - orb.radius, Math.max(orb.radius, orb.y + orb.vy * leftover));
        const appear = Math.min(1, (field.time - orb.born) / APPEAR_SECONDS);
        const strength = appear * (round.isShielded(orb) ? SHIELDED_ALPHA : 1);
        idle.push([orb, x, y, appear, strength]);
        const pulse = this.isCalm ? 0 : Math.sin(field.time * 2.2 + orb.phase);
        const flash = this.isCalm ? 0 : orb.flash;
        const reach = orb.radius * HALO_REACH * appear * (1 + pulse * 0.07 + flash * 0.3);
        this.place(this.halos[orb.type], x, y, reach, strength * Math.min(1, 0.78 + pulse * 0.1 + flash * 0.22));
      }
      // The orb that made a wave stays as its core and fades with it.
      for (const wave of round.waves) {
        if (wave.source !== 'orb') continue;
        const strength = Math.min(1, wave.radius / wave.peak + (wave.age < config.WAVE.expand ? 1 : 0));
        this.place(this.orbs[wave.type], wave.x, wave.y, wave.orb.radius * ORB_REACH * (0.5 + strength * 0.5), strength, wave.orb.angle);
      }

      context.globalCompositeOperation = 'source-over';
      for (const [orb, x, y, appear, strength] of idle) {
        this.place(this.orbs[orb.type], x, y, orb.radius * ORB_REACH * appear, strength, orb.angle);
      }

      context.globalCompositeOperation = 'lighter';
      for (let i = 0; i < effects.particleCount; i++) {
        const particle = effects.particles[i];
        const left = 1 - particle.age / particle.life;
        this.place(this.sparks[particle.color], particle.x, particle.y, particle.size * (0.5 + left), left);
      }

      context.globalCompositeOperation = 'source-over';
      for (const number of effects.numbers) this.drawNumber(number);
      if (aim && round.charge !== null) this.drawAim(aim, round.charge);
    }

    drawNumber({ x, y, text, color, size, age, life }) {
      const { context, pixelRatio } = this;
      const sprite = this.textSprite(text, color, size);
      const progress = age / life;
      const pop = age < 0.16 ? 0.5 + (age / 0.16) * 0.65 : 1 + 0.15 * Math.max(0, 1 - (age - 0.16) / 0.12);
      const width = sprite.width * pop;
      const height = sprite.height * pop;
      // Keeps numbers readable at the edges of the screen.
      const centerX = Math.min(this.canvas.width - width / 2, Math.max(width / 2, x * this.zoom));
      const rise = (1 - (1 - progress) ** 2) * 34 * pixelRatio;
      const centerY = Math.max(height / 2, y * this.zoom - rise);
      context.setTransform(1, 0, 0, 1, this.shiftX, this.shiftY);
      context.globalAlpha = Math.min(1, (1 - progress) * 2.5);
      context.drawImage(sprite, centerX - width / 2, centerY - height / 2, width, height);
    }

    textSprite(text, color, size) {
      const key = `${text}|${color}|${size}`;
      let sprite = this.texts.get(key);
      if (sprite) return sprite;
      if (this.texts.size >= TEXT_CACHE_LIMIT) this.texts.clear();
      const pixels = size * this.pixelRatio;
      const { deep, hot } = this.palettes[color];
      const layer = createLayer(1);
      layer.context.font = `700 ${pixels}px ${FONT}`;
      const width = layer.context.measureText(text).width;
      sprite = layer.canvas;
      sprite.width = Math.ceil(width + pixels);
      sprite.height = Math.ceil(pixels * 2);
      const { context } = layer;
      context.font = `700 ${pixels}px ${FONT}`; // resizing the canvas resets it
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillStyle = hot;
      context.shadowColor = deep;
      context.shadowBlur = pixels * 0.45;
      context.fillText(text, sprite.width / 2, sprite.height / 2);
      context.fillText(text, sprite.width / 2, sprite.height / 2);
      this.texts.set(key, sprite);
      return sprite;
    }

    /** A dashed circle when a click is ready, or an arc that fills up while it charges */
    drawAim({ x, y }, charge) {
      const { context, zoom } = this;
      context.setTransform(zoom, 0, 0, zoom, 0, 0);
      const isReady = charge === 1;
      context.globalAlpha = isReady ? 0.75 : 0.45;
      context.strokeStyle = config.CLICK.base;
      context.lineWidth = (1.5 * this.pixelRatio) / zoom;
      context.setLineDash(isReady ? [7, 7] : []);
      context.beginPath();
      context.arc(x, y, config.WAVE.radius, -TAU / 4, (charge - 0.25) * TAU);
      context.stroke();
      context.setLineDash([]);
      context.fillStyle = config.CLICK.hot;
      context.beginPath();
      context.arc(x, y, 2.5, 0, TAU);
      context.fill();
    }
  }

  /** A picture of one orb for the page, `size` in CSS pixels */
  function orbIcon(type, size) {
    const ratio = Math.min(3, Math.max(2, root.devicePixelRatio || 1));
    const { canvas, context } = createLayer(size * ratio);
    canvas.style.width = canvas.style.height = `${size}px`;
    canvas.setAttribute('aria-hidden', 'true');
    const pixels = size * ratio;
    context.globalAlpha = 0.55;
    context.drawImage(haloSprite(config.TYPES[type]), 0, 0, pixels, pixels);
    context.globalAlpha = 1;
    context.drawImage(orbSprite(type), pixels * 0.06, pixels * 0.06, pixels * 0.88, pixels * 0.88);
    return canvas;
  }

  Object.assign(root.ChainReaction, { Painter, orbIcon });
})(globalThis);
