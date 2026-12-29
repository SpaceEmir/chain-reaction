/* Plays rounds without a screen, for the balance report and the tests. */
'use strict';

require('../js/config.js');
require('../js/field.js');
require('../js/round.js');
require('../js/endless.js');

const { config, Round, EndlessRound } = globalThis.ChainReaction;

/** Repeatable random numbers (mulberry32) */
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Orbs that a normal wave would cover right now */
function crowd(field, x, y) {
  const reach = config.WAVE.radius;
  return field.orbs.filter((orb) => Math.hypot(orb.x - x, orb.y - y) < reach + orb.radius).length;
}

/** The most crowded of some places on the screen, as a player would see it at a glance */
function bestSpot(field, random) {
  let best = { count: -1 };
  for (let i = 0; i < 25; i++) {
    const x = (0.08 + random() * 0.84) * field.width;
    const y = (0.08 + random() * 0.84) * field.height;
    const count = crowd(field, x, y);
    if (count > best.count) best = { x, y, count };
  }
  return best;
}

/**
 * Players:
 * - 'random' clicks anywhere at once.
 * - 'careful' watches for up to six seconds, clicks once a good crowd forms, and is
 *   0.2 seconds late and a little off target.
 */
function play(options, { player, aspect, seed }) {
  const random = seeded(seed);
  const round = new Round(aspect, { ...options, random });
  const { field } = round;
  if (player === 'random') {
    round.fire(random() * field.width, random() * field.height);
  } else {
    const usual = (options.orbs * Math.PI * config.WAVE.radius ** 2) / config.FIELD_SIZE ** 2;
    let spot;
    for (let look = 0; look < 12; look++) {
      spot = bestSpot(field, random);
      if (spot.count >= Math.max(3, usual * 2 + 2)) break;
      round.advance(0.5);
    }
    round.advance(0.2);
    const miss = () => (random() - 0.5) * 30;
    const clamp = (value, max) => Math.min(max, Math.max(0, value));
    round.fire(clamp(spot.x + miss(), field.width), clamp(spot.y + miss(), field.height));
  }
  let seconds = 0;
  while (round.phase === 'running' && seconds < 300) {
    round.advance(0.1);
    seconds += 0.1;
  }
  return { round, seconds };
}

/**
 * Plays endless mode. Players look twice a second and use a click when:
 * - 'random': one is ready, anywhere on the screen.
 * - 'eager': one is ready, on the best crowd in sight.
 * - 'careful': a good crowd forms, or the field gets half full.
 * - 'patient': the field is three quarters full.
 */
function playEndless({ player, aspect, seed, maxSeconds = 1800, onEvent }) {
  const random = seeded(seed);
  const round = new EndlessRound(aspect, { random, onEvent });
  const { field } = round;
  while (round.phase !== 'over' && round.seconds < maxSeconds) {
    round.advance(0.5);
    if (!round.canFire) continue;
    const spot = player === 'random'
      ? { x: random() * field.width, y: random() * field.height }
      : bestSpot(field, random);
    const isTime = round.phase === 'ready' || {
      random: true,
      eager: true,
      careful: round.waves.length === 0 && (spot.count >= 6 || round.crowd > config.ENDLESS.limit * 0.5),
      patient: round.waves.length === 0 && round.crowd > config.ENDLESS.limit * 0.75,
    }[player];
    if (isTime) round.fire(spot.x, spot.y);
  }
  return round;
}

module.exports = { seeded, play, playEndless };
