/* Checks with simulated players that every level can realistically be passed. */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { play } = require('../tools/simulate.js');

const { config } = globalThis.ChainReaction;
const ROUNDS = 60;

function chance(level, player) {
  let wins = 0;
  for (let seed = 0; seed < ROUNDS; seed++) {
    wins += play(level, { player, aspect: seed % 2 ? 9 / 19.5 : 16 / 9, seed: 5000 + seed }).round.isWon;
  }
  return wins / ROUNDS;
}

test('there are 15 levels, each asking for more than the one before', () => {
  assert.equal(config.LEVELS.length, 15);
  config.LEVELS.forEach((level, index) => {
    assert.ok(level.target < level.orbs);
    if (index > 0) assert.ok(level.target > config.LEVELS[index - 1].target);
  });
});

test('a careful player passes any level within a few tries', () => {
  config.LEVELS.forEach((level, index) => {
    const result = chance(level, 'careful');
    assert.ok(result >= 0.2, `level ${index + 1}: ${result}`);
  });
});

test('the first level is easy and the last is much harder', () => {
  const first = chance(config.LEVELS[0], 'careful');
  const last = chance(config.LEVELS[14], 'careful');
  assert.ok(first >= 0.8, `first ${first}`);
  assert.ok(last <= first - 0.3, `last ${last}`);
});
