'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { seeded, play } = require('../tools/simulate.js');

const { Round, config, waveRadius } = globalThis.ChainReaction;
const { WAVE, TYPES } = config;

/** A round with still orbs at chosen places: [type, x, y] */
function arrange(orbs, options = {}) {
  const events = [];
  const round = new Round(1, { orbs: orbs.length, random: seeded(3), onEvent: (event) => events.push(event), ...options });
  round.field.orbs.forEach((orb, index) => {
    const [type, x, y] = orbs[index];
    Object.assign(orb, { type, x, y, vx: 0, vy: 0, speed: 0, radius: 10, angle: 0 });
  });
  return { round, events, orbs: round.field.orbs };
}

function finish(round) {
  for (let i = 0; i < 3000 && round.phase === 'running'; i++) round.advance(0.1);
  assert.equal(round.phase, 'over');
}

test('only one wave can be released per round', () => {
  const { round } = arrange([['blue', 900, 900]]);
  assert.equal(round.fire(100, 100), true);
  assert.equal(round.fire(500, 500), false);
  assert.equal(round.activeWaves, 1);
  finish(round);
  assert.equal(round.fire(500, 500), false);
});

test('a click outside the field does not use up the wave', () => {
  const { round } = arrange([['blue', 900, 900]]);
  for (const [x, y] of [[-1, 5], [5, 1001], [NaN, 5]]) assert.equal(round.fire(x, y), false);
  assert.equal(round.fire(5, 5), true);
});

test('a wave expands, holds, contracts and disappears', () => {
  const wave = { peak: 100, hold: 1 };
  assert.equal(waveRadius(wave, 0), 0);
  const growing = waveRadius(wave, WAVE.expand / 2);
  assert.ok(growing > 0 && growing < 100);
  assert.equal(waveRadius(wave, WAVE.expand + 0.5), 100);
  const closing = waveRadius(wave, WAVE.expand + 1 + WAVE.contract / 2);
  assert.ok(closing > 0 && closing < 100);
  assert.equal(waveRadius(wave, WAVE.expand + 1 + WAVE.contract), 0);
});

test('a click that touches nothing ends the round with no score', () => {
  const { round, events } = arrange([['blue', 900, 900]]);
  round.fire(100, 100);
  finish(round);
  assert.deepEqual([round.activated, round.score, round.maxDepth, round.activeWaves], [0, 0, 0, 0]);
  assert.equal(events.filter((event) => event.type === 'end').length, 1);
});

test('a round does not end before the click', () => {
  const { round } = arrange([['blue', 900, 900]]);
  round.advance(30);
  assert.equal(round.phase, 'ready');
});

test('depth grows along a chain and multiplies the points', () => {
  // Each orb is in reach of the one before it only.
  const { round, orbs } = arrange([['blue', 160, 500], ['blue', 240, 500], ['blue', 320, 500], ['blue', 700, 500]]);
  round.fire(80, 500);
  finish(round);
  assert.deepEqual(orbs.map((orb) => orb.depth), [1, 2, 3, 0]);
  assert.equal(round.score, 10 + 20 + 30);
  assert.equal(round.activated, 3);
  assert.equal(round.maxDepth, 3);
});

test('gold is worth ten times the points at its depth', () => {
  const { round } = arrange([['blue', 160, 500], ['gold', 240, 500]]);
  round.fire(80, 500);
  finish(round);
  assert.equal(round.score, 10 + 10 * 2 * 10);
});

test('an activated orb stops where it was touched', () => {
  const { round, orbs } = arrange([['blue', 240, 500]]);
  Object.assign(orbs[0], { vx: -60, vy: 0, speed: 60 });
  round.fire(100, 500);
  while (orbs[0].state === 'idle' && round.phase === 'running') round.advance(1 / 120);
  const { x, y } = orbs[0];
  round.advance(0.5);
  assert.deepEqual([orbs[0].x, orbs[0].y, orbs[0].vx, orbs[0].vy], [x, y, 0, 0]);
});

test('red reaches twice as far', () => {
  const reachable = (type) => {
    const { round } = arrange([[type, 300, 500], ['blue', 300 + WAVE.radius * 1.8, 500]]);
    round.fire(230, 500);
    finish(round);
    return round.activated;
  };
  assert.equal(reachable('blue'), 1);
  assert.equal(reachable('red'), 2);
});

test('green waves stay open longer', () => {
  const duration = (type) => {
    const { round } = arrange([[type, 300, 500]]);
    round.fire(300, 500);
    let steps = 0;
    while (round.phase === 'running') { round.advance(1 / 120); steps++; }
    return steps / 120;
  };
  assert.ok(Math.abs(duration('green') - duration('blue') - WAVE.hold * (TYPES.green.hold - 1)) < 0.02);
});

test('purple pulls idle orbs nearby, but not distant ones', () => {
  const { round, orbs } = arrange([['purple', 300, 500], ['blue', 480, 500], ['blue', 900, 500]]);
  round.fire(260, 500);
  finish(round);
  assert.equal(orbs[1].state, 'spent');
  assert.ok(orbs[1].x < 480);
  assert.equal(orbs[2].x, 900);
});

test('white sends out three smaller waves that share its depth and never split', () => {
  const { round, events } = arrange([['white', 500, 500]]);
  round.fire(500, 500);
  finish(round);
  const waves = events.filter((event) => event.type === 'wave').map((event) => event.wave);
  const small = waves.filter((wave) => wave.source === 'split');
  assert.equal(waves.length, 1 + 1 + 3);
  assert.equal(small.length, 3);
  for (const wave of small) {
    assert.ok(wave.peak < WAVE.radius);
    assert.equal(wave.depth, 1);
  }
});

test('an orb inside several waves counts once', () => {
  const { round, events } = arrange([['blue', 480, 500], ['blue', 520, 500], ['blue', 500, 560]]);
  round.fire(500, 500);
  finish(round);
  assert.equal(round.activated, 3);
  assert.equal(new Set(events.filter((event) => event.type === 'activate').map((event) => event.orb)).size, 3);
});

test('every round ends, sets off each orb at most once and adds up', () => {
  for (const type of [null, ...Object.keys(TYPES)]) {
    for (let seed = 0; seed < 12; seed++) {
      const events = [];
      const { round, seconds } = play(
        { orbs: 90, types: type ? [type] : undefined, onEvent: (event) => events.push(event) },
        { player: 'random', aspect: 1.6, seed },
      );
      assert.equal(round.phase, 'over', `${type} ${seed}`);
      assert.ok(seconds < 120);
      const hits = events.filter((event) => event.type === 'activate');
      assert.equal(new Set(hits.map((event) => event.orb)).size, hits.length);
      assert.equal(round.activated, hits.length);
      assert.equal(round.score, hits.reduce((sum, event) => sum + 10 * event.depth * TYPES[event.orb.type].multiplier, 0));
      const whites = hits.filter((event) => event.orb.type === 'white').length;
      assert.equal(events.filter((event) => event.type === 'wave').length, 1 + hits.length + whites * 3);
      assert.ok(round.field.orbs.every((orb) => orb.state !== 'active'));
    }
  }
});

test('a chain plays out the same at any frame rate', () => {
  const run = (fps) => {
    const round = new Round(1.6, { orbs: 60, random: seeded(11) });
    round.fire(round.field.width / 2, round.field.height / 2);
    for (let i = 0; i < fps * 60; i++) round.advance(1 / fps);
    return [round.phase, round.score, round.activated, round.maxDepth];
  };
  assert.deepEqual(run(30), run(60));
  assert.deepEqual(run(144), run(60));
});

test('changing the screen shape in mid-chain keeps the round going', () => {
  const round = new Round(1.6, { orbs: 60, random: seeded(5) });
  round.fire(600, 400);
  for (let i = 0; i < 40; i++) {
    round.advance(0.1);
    round.resize(i % 2 ? 1.6 : 0.5);
  }
  finish(round);
  for (const orb of round.field.orbs) assert.ok(Number.isFinite(orb.x) && Number.isFinite(orb.y));
});
