'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
require('../js/config.js');
require('../js/store.js');

const { Store, SAVE_KEY, config } = globalThis.ChainReaction;

function memory(text = null) {
  return { text, getItem() { return this.text; }, setItem(key, value) { assert.equal(key, SAVE_KEY); this.text = value; } };
}
const round = (score, isWon = false, activated = 5, maxDepth = 3) => ({ score, isWon, activated, maxDepth });

test('passing a level unlocks the next one, for good', () => {
  const storage = memory();
  const store = new Store(storage);
  assert.deepEqual([store.isUnlocked(0), store.isUnlocked(1), store.nextLevel], [true, false, 0]);
  store.recordRound(0, round(50, false));
  assert.equal(store.isUnlocked(1), false);
  store.recordRound(0, round(90, true));
  store.recordRound(0, round(10, false));
  const later = new Store(storage);
  assert.deepEqual([later.isUnlocked(1), later.isUnlocked(2), later.nextLevel], [true, false, 1]);
  assert.equal(later.state.levels[0].best, 90);
});

test('the classic list keeps the best scores in order', () => {
  const store = new Store(memory());
  for (const score of [100, 700, 0, 300, 500, 200, 600]) store.recordRound('classic', round(score));
  assert.deepEqual(store.state.highScores.map((entry) => entry.score), [700, 600, 500, 300, 200]);
  assert.deepEqual(store.recordRound('classic', round(800)), { previous: 700, isBest: true });
  assert.equal(store.recordRound('classic', round(800)).isBest, false);
});

test('statistics keep the best chain depth and the totals', () => {
  const store = new Store(memory());
  store.recordRound('classic', round(10, false, 20, 9));
  store.recordRound(2, round(10, false, 30, 4));
  assert.deepEqual(store.state.stats, { rounds: 2, totalOrbs: 50, mostOrbs: 30, bestDepth: 9 });
});

test('settings are saved', () => {
  const storage = memory();
  new Store(storage).set('sound', false);
  new Store(storage).set('shake', false);
  assert.deepEqual(new Store(storage).state.settings, { sound: false, shake: false });
});

test('damaged or blocked storage starts a fresh game that still works', () => {
  for (const text of ['{', '[]', '7', '{"levels":5,"stats":{"rounds":"x"},"highScores":[null,{"score":-4}]}']) {
    const store = new Store(memory(text));
    assert.equal(store.state.levels.length, config.LEVELS.length);
    assert.equal(store.state.stats.rounds, 0);
    assert.deepEqual(store.state.highScores, []);
  }
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  for (const storage of [null, blocked]) {
    const store = new Store(storage);
    store.recordRound(0, round(90, true));
    store.recordRound(1, round(20, true));
    assert.equal(store.isUnlocked(2), true);
  }
});

test('endless has its own score list and leaves "most orbs with one click" alone', () => {
  const store = new Store(memory());
  store.recordRound('classic', round(900, false, 40));
  const outcome = store.recordRound('endless', { ...round(5000, false, 400, 21), seconds: 154.7 });
  assert.deepEqual(outcome, { previous: 0, isBest: true });
  assert.deepEqual(store.state.endlessScores, [{ score: 5000, orbs: 400, depth: 21, seconds: 154 }]);
  assert.equal(store.state.highScores.length, 1);
  assert.equal(store.state.stats.mostOrbs, 40);
  assert.equal(store.state.stats.bestDepth, 21);
});

test('a save from before endless mode keeps its progress', () => {
  const old = { schema: 1, levels: [{ passed: true, best: 150 }], highScores: [{ score: 6340, orbs: 44, depth: 19 }], stats: { rounds: 7 } };
  const { state } = new Store(memory(JSON.stringify(old)));
  assert.equal(state.levels[0].best, 150);
  assert.equal(state.highScores[0].score, 6340);
  assert.deepEqual(state.endlessScores, []);
});
