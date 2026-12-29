/*
 * Shared namespace and all tuning values. When VERSION changes, change the ?v= in
 * index.html too, so browsers never mix cached files from two versions.
 */
(function (root) {
  'use strict';

  const ChainReaction = root.ChainReaction || (root.ChainReaction = {});

  ChainReaction.config = {
    VERSION: '0.7.0',

    /*
     * The game runs in its own units. The field always covers the same area, whatever
     * the screen, so a level is equally crowded on a phone and on a desktop.
     */
    FIELD_SIZE: 1000, // square root of the field's area
    STEP_SECONDS: 1 / 120, // fixed, so a chain does not depend on the frame rate
    MAX_FRAME_SECONDS: 0.1, // after a stall, orbs glide on instead of jumping

    RADIUS: { min: 10, max: 17 },
    SPEED: { min: 45, max: 130 }, // units per second
    FLASH_SECONDS: 0.45, // glow after hitting an edge

    WAVE: { radius: 78, expand: 0.45, hold: 1.15, contract: 0.4 }, // seconds
    POINTS: 10, // times the depth and the orb's multiplier

    /*
     * weight: share of the orbs. radius and hold: compared with a normal wave.
     * deep, base and hot: the orb's colors from halo to core.
     */
    TYPES: {
      blue: {
        name: 'Blue', effect: 'Normal wave', weight: 48,
        radius: 1, hold: 1, multiplier: 1, deep: '#0a6bff', base: '#48b8ff', hot: '#dff3ff',
      },
      red: {
        name: 'Red', effect: 'Wave twice as wide', weight: 10,
        radius: 2, hold: 1, multiplier: 1, deep: '#ff1f2e', base: '#ff5a4d', hot: '#ffe0d6',
      },
      green: {
        name: 'Green', effect: 'Wave lasts longer', weight: 14,
        radius: 1, hold: 2.6, multiplier: 1, deep: '#00b35f', base: '#3df09a', hot: '#dcffee',
      },
      purple: {
        name: 'Purple', effect: 'Pulls nearby orbs in', weight: 12,
        radius: 1, hold: 1.3, multiplier: 1, pull: true, deep: '#7a1fff', base: '#b479ff', hot: '#f0e3ff',
      },
      gold: {
        name: 'Gold', effect: 'Worth ten times the points', weight: 6,
        radius: 1, hold: 1, multiplier: 10, deep: '#e09a00', base: '#ffd23f', hot: '#fff6d1',
      },
      white: {
        name: 'White', effect: 'Sends out three smaller waves', weight: 10,
        radius: 1, hold: 1, multiplier: 1, split: true, deep: '#8fa6c8', base: '#e6eefc', hot: '#ffffff',
      },
    },

    /* The player's own wave, in the same form as an orb type */
    CLICK: { deep: '#ff5a1a', base: '#ff9d52', hot: '#ffe6cc' },

    /* Purple: how far it reaches, how hard it pulls and how fast orbs may get. */
    PULL: { range: 270, strength: 420, maxSpeed: 230, recovery: 1.2 },
    /* White: small waves around the orb, released when its own wave is fully open. */
    SPLIT: { count: 3, radius: 0.62, distance: 1.05 },

    CLASSIC: { orbs: 60 },

    /*
     * The field starts with `orbs`, and more keep coming until it holds `limit`.
     * recharge: seconds per new click. spawn: orbs per second, rising every minute.
     */
    ENDLESS: { orbs: 30, limit: 70, recharge: 7, maxClicks: 3, spawn: { start: 2, growth: 1 } },

    /*
     * target: orbs to set off. Tuned with tools/balance.js, which prints how often
     * careful and random clicks reach each target.
     */
    LEVELS: [
      { orbs: 30, target: 3, types: ['blue'] },
      { orbs: 32, target: 4, types: ['blue'] },
      { orbs: 34, target: 5, types: ['blue', 'red'] },
      { orbs: 36, target: 6, types: ['blue', 'red'] },
      { orbs: 38, target: 8, types: ['blue', 'red', 'green'] },
      { orbs: 40, target: 9, types: ['blue', 'red', 'green'] },
      { orbs: 40, target: 13, types: ['blue', 'red', 'green', 'purple'] },
      { orbs: 42, target: 16, types: ['blue', 'red', 'green', 'purple'] },
      { orbs: 44, target: 19, types: ['blue', 'red', 'green', 'purple', 'white'] },
      { orbs: 46, target: 22, types: ['blue', 'red', 'green', 'purple', 'white'] },
      { orbs: 48, target: 25, types: ['blue', 'red', 'green', 'purple', 'white', 'gold'] },
      { orbs: 50, target: 28, types: ['blue', 'red', 'green', 'purple', 'white', 'gold'] },
      { orbs: 52, target: 32, types: ['blue', 'red', 'green', 'purple', 'white', 'gold'] },
      { orbs: 54, target: 36, types: ['blue', 'red', 'green', 'purple', 'white', 'gold'] },
      { orbs: 56, target: 41, types: ['blue', 'red', 'green', 'purple', 'white', 'gold'] },
    ],

    HIGH_SCORES: 5,
    MAX_PIXEL_RATIO: 2,
  };
})(globalThis);
