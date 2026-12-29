'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { seeded, playEndless } = require('../tools/simulate.js');

const { EndlessRound, config } = globalThis.ChainReaction;
const { orbs, limit, recharge, maxClicks } = config.ENDLESS;

function start(seed = 1) {
  const events = [];
  const round = new EndlessRound(1.6, { random: seeded(seed), onEvent: (event) => events.push(event) });
  return { round, events };
}
/** Uses the first click in a spot without orbs */
function clickOnNothing(round) {
  round.field.orbs = [];
  round.fire(1, 1);
}

test('nothing happens before the first click', () => {
  const { round } = start();
  round.advance(60);
  assert.deepEqual([round.phase, round.crowd, round.clicks, round.seconds], ['ready', orbs, 1, 0]);
});

test('a new click is earned at regular intervals, up to a maximum', () => {
  const { round, events } = start();
  clickOnNothing(round);
  assert.equal(round.canFire, false);
  assert.equal(round.fire(5, 5), false);
  round.advance(recharge - 0.1);
  assert.equal(round.clicks, 0);
  assert.ok(round.charge > 0.95 && round.charge < 1);
  round.advance(0.2);
  assert.equal(round.clicks, 1);
  assert.equal(round.canFire, true);
  round.advance(recharge);
  assert.equal(round.clicks, 2);
  if (round.phase === 'running') round.advance(recharge * 3);
  assert.ok(round.clicks <= maxClicks);
  assert.equal(events.filter((event) => event.type === 'click-earned').length, round.clicks);
});

test('orbs keep appearing, faster over time', () => {
  const { round } = start();
  clickOnNothing(round);
  round.advance(5);
  const early = round.crowd;
  const { start: rate } = config.ENDLESS.spawn;
  assert.ok(Math.abs(early - rate * 5) <= 2, `${early}`);
  const before = round.spawnRate;
  round.advance(5);
  assert.ok(round.spawnRate > before);
});

test('orbs that appear during a chain are not part of it, but the next chain can use them', () => {
  const { round } = start();
  clickOnNothing(round);
  round.advance(0.5);
  const orb = round.field.createOrb('blue');
  Object.assign(orb, { x: 40, y: 40, vx: 0, vy: 0, speed: 0 });
  round.field.orbs.push(orb);
  assert.equal(round.isShielded(orb), true);
  round.advance(0.8);
  assert.equal(orb.state, 'idle');
  while (!round.canFire) round.advance(0.1);
  round.fire(40, 40);
  assert.equal(round.isShielded(orb), false);
  round.advance(0.5);
  assert.equal(orb.state, 'active');
});

test('the round ends when the field is full, and never holds more than the limit', () => {
  const { round, events } = start();
  clickOnNothing(round);
  let most = 0;
  for (let i = 0; i < 6000 && round.phase !== 'over'; i++) {
    round.advance(0.1);
    most = Math.max(most, round.crowd);
  }
  assert.equal(round.phase, 'over');
  assert.equal(most, limit);
  assert.equal(round.canFire, false);
  assert.equal(round.charge, null);
  assert.equal(events.filter((event) => event.type === 'end').length, 1);
});

test('every chain ends, even with orbs pouring in', () => {
  for (let seed = 0; seed < 10; seed++) {
    const { round } = start(seed);
    round.seconds = 1200; // late in a very long game
    round.fire(round.field.width / 2, round.field.height / 2);
    round.clicks = -1000; // no further clicks
    let seconds = 0;
    while (round.waves.length > 0 && seconds < 200) {
      round.advance(0.1);
      seconds += 0.1;
    }
    assert.ok(seconds < 60, `seed ${seed}: ${seconds}`);
  }
});

test('finished orbs are dropped, so long games stay fast', () => {
  let most = 0;
  let activated = 0;
  const round = playEndless({
    player: 'careful', aspect: 1.6, seed: 4,
    onEvent: (event) => { if (event.type === 'activate') activated += 1; },
  });
  most = round.field.orbs.length;
  assert.ok(activated > limit);
  assert.equal(round.activated, activated);
  assert.ok(most <= limit);
});

test('every run ends, and careful play lasts longer than random clicks', () => {
  const typical = (player) => {
    const times = [];
    for (let seed = 0; seed < 25; seed++) {
      const round = playEndless({ player, aspect: seed % 2 ? 0.46 : 1.78, seed });
      assert.equal(round.phase, 'over');
      times.push(round.seconds);
    }
    return times.sort((a, b) => a - b)[12];
  };
  const careful = typical('careful');
  assert.ok(careful > 90 && careful < 480, `careful ${careful}`);
  assert.ok(careful > typical('random') * 1.25);
});
