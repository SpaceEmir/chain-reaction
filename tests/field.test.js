/* Run all tests with: node --test tests/*.test.js */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { seeded } = require('../tools/simulate.js');

const { Field, config, reflect, pickTypes } = globalThis.ChainReaction;

const newField = (aspect = 1.6) => new Field(aspect, { orbs: 60, random: seeded(7) });
const speed = (orb) => Math.hypot(orb.vx, orb.vy);
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} is not ${expected}`);

function assertInside(field) {
  for (const orb of field.orbs) {
    assert.ok(orb.x >= orb.radius - 1e-6 && orb.x <= field.width - orb.radius + 1e-6, `x ${orb.x}`);
    assert.ok(orb.y >= orb.radius - 1e-6 && orb.y <= field.height - orb.radius + 1e-6, `y ${orb.y}`);
  }
}

test('a field starts with moving orbs inside its edges, heading every way', () => {
  const field = newField();
  assert.equal(field.orbs.length, 60);
  assertInside(field);
  for (const orb of field.orbs) assert.ok(speed(orb) >= config.SPEED.min - 1e-6);
  assert.equal(new Set(field.orbs.map((orb) => `${orb.vx > 0}${orb.vy > 0}`)).size, 4);
});

test('the field covers the same area on every screen shape', () => {
  for (const aspect of [0.46, 1, 1.78, 3]) {
    const field = newField(aspect);
    near(field.width * field.height, config.FIELD_SIZE ** 2);
    near(field.width / field.height, aspect);
  }
});

test('reflect turns an orb around at either edge, also several times in one step', () => {
  assert.deepEqual(reflect(-5, -10, 0, 100), { position: 5, velocity: 10, hit: true });
  assert.deepEqual(reflect(105, 10, 0, 100), { position: 95, velocity: -10, hit: true });
  assert.deepEqual(reflect(50, 10, 0, 100), { position: 50, velocity: 10, hit: false });
  assert.deepEqual(reflect(230, 10, 0, 100), { position: 30, velocity: 10, hit: true });
});

test('orbs stay inside and keep their speed over five minutes', () => {
  const field = newField();
  const before = field.orbs.map(speed);
  for (let i = 0; i < 60 * 300; i++) field.step(1 / 60);
  assertInside(field);
  field.orbs.forEach((orb, index) => near(speed(orb), before[index]));
});

test('resizing keeps every orb inside, with its heading', () => {
  const field = newField();
  const headings = field.orbs.map((orb) => Math.atan2(orb.vy, orb.vx));
  for (const aspect of [0.46, 5, 0.1, 1.6]) {
    field.resize(aspect);
    assertInside(field);
  }
  field.orbs.forEach((orb, index) => near(Math.atan2(orb.vy, orb.vx), headings[index]));
});

test('every type gets its fair share of a round, rounded up or down', () => {
  const types = Object.keys(config.TYPES);
  const total = types.reduce((sum, type) => sum + config.TYPES[type].weight, 0);
  for (let seed = 0; seed < 200; seed++) {
    const picked = pickTypes(60, types, seeded(seed));
    assert.equal(picked.length, 60);
    for (const type of types) {
      const expected = (60 * config.TYPES[type].weight) / total;
      const count = picked.filter((other) => other === type).length;
      assert.ok(count >= Math.floor(expected) && count <= Math.ceil(expected), `${type}: ${count}`);
    }
  }
});

test('over many rounds the type shares match their weights', () => {
  const types = Object.keys(config.TYPES);
  const total = types.reduce((sum, type) => sum + config.TYPES[type].weight, 0);
  const random = seeded(1);
  const counts = {};
  for (let i = 0; i < 4000; i++) for (const type of pickTypes(37, types, random)) counts[type] = (counts[type] || 0) + 1;
  for (const type of types) {
    const share = counts[type] / (4000 * 37);
    assert.ok(Math.abs(share - config.TYPES[type].weight / total) < 0.003, `${type}: ${share}`);
  }
});
