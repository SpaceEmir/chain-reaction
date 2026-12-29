/* Runs the frame loop and connects the round, the drawing, the sound and the page. */
(function (root) {
  'use strict';

  const { config, Round, EndlessRound, Store, Effects, Painter, Sound, Screens, Hud } = root.ChainReaction;
  const byId = (id) => document.getElementById(id);

  const RESULT_DELAY = 0.8; // seconds between the last wave and the result
  const DEMO = { orbs: 44, wait: 1.4, rest: 1.6 }; // the chain behind the main menu
  const AIM_STEP = 22; // field units per arrow key press
  const SLOW_FRAME = 1 / 40; // seconds
  const SLOW_FRAMES = 25; // this many slow frames in a row lower the detail

  const canvas = byId('stage');
  const calmQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const store = new Store(getStorage());
  const painter = new Painter(canvas);
  const effects = new Effects();
  const sound = new Sound();
  const hud = new Hud();
  const screens = new Screens(store, { onAction: act, onLevel: start });

  let round = null;
  let game = 'classic'; // or 'endless', or the index of the level played
  let isDemo = true;
  let isPaused = false;
  let countdown = null; // seconds until the next demo step or the result
  let outcome = null;
  let aim = null; // where the wave would be released, or null
  let finger = null; // pointer id of the finger that is aiming, or null
  let frame = 0;
  let lastTime = null; // null: the next frame only sets the clock
  let slowFrames = 0;
  let resolution = 1; // lowered between rounds on slow devices

  /** Reading localStorage can throw when the browser blocks site data. */
  function getStorage() {
    try {
      return window.localStorage;
    } catch (error) {
      return null;
    }
  }

  const aspect = () => Math.max(1, canvas.clientWidth) / Math.max(1, canvas.clientHeight);
  const isPlaying = () => !isDemo && !isPaused && screens.current === null;

  /* ---------- Rounds ---------- */

  function begin(next) {
    round = next;
    effects.clear();
    aim = null;
    finger = null;
    countdown = null;
    outcome = null;
    if (painter.isSimple && resolution === 1 && painter.pixelRatio > 1) {
      resolution = 0.6;
      fit();
    }
  }

  function startDemo() {
    isDemo = true;
    begin(new Round(aspect(), { orbs: DEMO.orbs, onEvent }));
    countdown = DEMO.wait;
  }

  function startRound() {
    isDemo = false;
    if (game === 'endless') begin(new EndlessRound(aspect(), { onEvent }));
    else begin(new Round(aspect(), { ...(game === 'classic' ? config.CLASSIC : config.LEVELS[game]), onEvent }));
    screens.open(null);
    hud.setOpen(true);
    hud.start(game, round);
    canvas.focus({ preventScroll: true });
    setPaused(false);
  }

  /** @param next a level's index, 'classic' or 'endless' */
  function start(next) {
    if (typeof next === 'number' && !store.isUnlocked(next)) return;
    game = next;
    startRound();
  }

  function openMenu(id = 'menu') {
    hud.setOpen(false);
    setPaused(false);
    startDemo();
    screens.open('menu');
    if (id !== 'menu') screens.open(id, { isChild: true });
  }

  function release(x, y) {
    if (!isPlaying() || !round.fire(x, y)) return;
    sound.release();
  }

  function onEvent(event) {
    if (event.type === 'wave') showWave(event.wave);
    if (event.type === 'activate') showActivation(event);
    if (event.type === 'click-earned') sound.earn();
    if (event.type !== 'end') return;
    if (isDemo) {
      countdown = DEMO.rest;
    } else {
      outcome = store.recordRound(game, round);
      countdown = RESULT_DELAY;
    }
  }

  function showWave({ source, x, y, peak }) {
    if (source === 'click') {
      effects.ring(x, y, 'click', peak * 1.7, 0.7);
      effects.burst(x, y, 'click', 26, 300);
      if (!isDemo) effects.shake(0.3);
    } else if (source === 'split') {
      effects.burst(x, y, 'white', 5, 120);
    }
  }

  function showActivation({ orb, points, depth, justWon }) {
    const { x, y, type } = orb;
    const isBig = type === 'red' || type === 'gold';
    effects.ring(x, y, type, config.WAVE.radius * config.TYPES[type].radius * 1.45);
    effects.burst(x, y, type, isBig ? 24 : 13, isBig ? 330 : 230);
    if (isDemo) return;
    effects.number(x, y, `+${points}`, type, type === 'gold' ? 34 : Math.min(28, 17 + depth));
    effects.shake(type === 'red' ? 0.32 : 0.14);
    sound.activate(type, depth);
    if (justWon) {
      effects.ring(x, y, 'green', 620, 1.1);
      sound.target();
    }
  }

  function endCountdown() {
    countdown = null;
    if (!isDemo) {
      sound.finish(typeof game === 'number' ? round.isWon : outcome.isBest);
      hud.setOpen(false);
      screens.showResult(game, round, outcome);
    } else if (round.phase === 'ready') {
      const { width, height } = round.field;
      round.fire(width * (0.45 + Math.random() * 0.45), height * (0.2 + Math.random() * 0.6));
    } else {
      startDemo();
    }
  }

  /* ---------- Buttons ---------- */

  function act(name) {
    if (name === 'play') start(store.nextLevel);
    if (name === 'classic' || name === 'endless') start(name);
    if (name === 'retry') startRound();
    if (name === 'next') start(game + 1 < config.LEVELS.length ? game + 1 : 'classic');
    if (name === 'resume') setPaused(false);
    if (name === 'menu') openMenu();
    if (name === 'levels') openMenu('levels');
  }

  function setPaused(next) {
    if (isPaused !== next) {
      isPaused = next;
      screens.open(isPaused ? 'paused' : null);
      if (!isPaused) canvas.focus({ preventScroll: true });
    }
    cancelAnimationFrame(frame);
    lastTime = null;
    if (!isPaused) frame = requestAnimationFrame(tick);
  }

  function pause() {
    if (isPlaying() && round.phase !== 'over') setPaused(true);
  }

  function applySettings() {
    const { settings } = store.state;
    sound.setOn(settings.sound);
    effects.canShake = settings.shake === null ? !calmQuery.matches : settings.shake;
    painter.isCalm = calmQuery.matches;
    byId('sound').checked = settings.sound;
    byId('shake').checked = effects.canShake;
  }

  /* ---------- Pointer and keys ---------- */

  function toField(event) {
    const box = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) / box.width) * round.field.width,
      y: ((event.clientY - box.top) / box.height) * round.field.height,
    };
  }

  // A mouse releases the wave on press. A finger may slide to aim and releases on lift.
  function onPointerDown(event) {
    if (!event.isPrimary || event.button !== 0 || !isPlaying() || !round.canFire) return;
    const point = toField(event);
    if (event.pointerType === 'mouse') {
      release(point.x, point.y);
    } else {
      finger = event.pointerId;
      aim = point;
    }
  }

  function onPointerMove(event) {
    if (!event.isPrimary || !isPlaying()) return;
    const isAiming = event.pointerType === 'mouse' ? finger === null : finger === event.pointerId;
    if (isAiming) aim = toField(event);
  }

  function onPointerUp(event) {
    if (finger === null || event.pointerId !== finger) return;
    const point = toField(event);
    cancelAim();
    release(point.x, point.y);
  }

  function cancelAim() {
    aim = null;
    finger = null;
  }

  function moveAim(dx, dy) {
    if (round.charge === null) return;
    const { width, height } = round.field;
    const from = aim || { x: width / 2, y: height / 2 };
    aim = {
      x: Math.min(width, Math.max(0, from.x + dx * AIM_STEP)),
      y: Math.min(height, Math.max(0, from.y + dy * AIM_STEP)),
    };
  }

  const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

  function onKeyDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const isOnButton = event.target instanceof HTMLButtonElement || event.target instanceof HTMLInputElement;
    const key = event.key.toLowerCase();
    if (ARROWS[event.key] && isPlaying()) {
      event.preventDefault();
      moveAim(...ARROWS[event.key]);
      return;
    }
    if (event.repeat) return;
    if (key === 'escape') {
      if (isPlaying()) pause();
      else if (screens.canGoBack) screens.back();
      else if (isPaused) setPaused(false);
    } else if (key === 'p' || (event.code === 'Space' && !isOnButton)) {
      if (event.code === 'Space') event.preventDefault();
      if (screens.current === 'paused') setPaused(false);
      else pause();
    } else if (key === 'r') {
      if (!isDemo && (isPlaying() || screens.current === 'paused' || screens.current === 'result')) startRound();
    } else if (key === 'enter' && !isOnButton && isPlaying() && round.canFire) {
      const { width, height } = round.field;
      const point = aim || { x: width / 2, y: height / 2 };
      release(point.x, point.y);
    }
  }

  /* ---------- Frame loop ---------- */

  const pixelRatio = () => Math.min(window.devicePixelRatio || 1, config.MAX_PIXEL_RATIO) * resolution;

  function fit() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const ratio = pixelRatio();
    if (!width || !height) return;
    if (width === painter.width && height === painter.height && ratio === painter.pixelRatio) return;
    painter.resize(width, height, ratio);
    round.resize(aspect());
    painter.draw(round, effects, aim); // resizing clears the canvas, also while paused
  }

  /** Drops the finest details if the device cannot keep up during a chain. */
  function watchSpeed(elapsed) {
    if (painter.isSimple || round.activeWaves < 4 || elapsed > 0.5) return;
    slowFrames = elapsed > SLOW_FRAME ? slowFrames + 1 : 0;
    if (slowFrames < SLOW_FRAMES) return;
    painter.isSimple = true;
    effects.density = 0.4;
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (pixelRatio() !== painter.pixelRatio) fit(); // moved to another display
    const elapsed = lastTime === null ? 0 : Math.max(0, (now - lastTime) / 1000);
    const seconds = Math.min(elapsed, config.MAX_FRAME_SECONDS);
    lastTime = now;
    watchSpeed(elapsed);
    round.advance(seconds);
    effects.update(seconds);
    if (countdown !== null && (countdown -= seconds) <= 0) endCountdown();
    if (!isDemo) hud.update(round, seconds);
    painter.draw(round, effects, aim);
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', cancelAim);
  canvas.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse' && finger === null) aim = null; });
  document.addEventListener('keydown', onKeyDown);
  for (const type of ['pointerup', 'keydown', 'click']) document.addEventListener(type, () => sound.unlock(), true);
  document.addEventListener('click', (event) => { if (event.target.closest('button, input')) sound.click(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  byId('pause').addEventListener('click', pause);
  byId('sound').addEventListener('change', (event) => { store.set('sound', event.target.checked); applySettings(); });
  byId('shake').addEventListener('change', (event) => { store.set('shake', event.target.checked); applySettings(); });
  calmQuery.addEventListener('change', applySettings);
  window.addEventListener('resize', fit);

  applySettings();
  openMenu();
  fit();
  new ResizeObserver(fit).observe(canvas);
})(globalThis);
