/*
 * Prints how hard each level is. Run with: node tools/balance.js [rounds]
 * "careful" and "random" are the chances of reaching the target in one try.
 * For endless mode it prints how long four kinds of players last.
 * Levels are simulated side by side, leaving some processor cores free.
 */
'use strict';

const os = require('node:os');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const { play, playEndless } = require('./simulate.js');

const { config } = globalThis.ChainReaction;
const ASPECTS = { phone: 9 / 19.5, desktop: 16 / 9 };
const LEVELS = [
  ...config.LEVELS.map((level, index) => ({ name: `level ${index + 1}`, ...level })),
  { name: 'classic', ...config.CLASSIC },
];
const PLAYERS = ['random', 'eager', 'careful', 'patient'];
const at = (values, share) => values.sort((a, b) => a - b)[Math.floor(share * (values.length - 1))];

function report(level, rounds) {
  const row = { level: level.name, orbs: level.orbs, target: level.target || '-' };
  for (const [screen, aspect] of Object.entries(ASPECTS)) {
    for (const player of ['careful', 'random']) {
      const games = Array.from({ length: rounds }, (_, seed) => play(level, { player, aspect, seed }));
      if (level.target) {
        const wins = games.filter((game) => game.round.isWon).length;
        row[`${screen} ${player}`] = `${Math.round((100 * wins) / rounds)}%`;
      }
      if (player === 'careful') {
        const typical = (pick) => at(games.map(pick), 0.5);
        const counts = games.map((game) => game.round.activated);
        row[`${screen} orbs 25/50/75/90`] = [0.25, 0.5, 0.75, 0.9].map((share) => at(counts, share)).join(' ');
        if (screen === 'desktop') {
          row.score = typical((game) => game.round.score);
          row.depth = typical((game) => game.round.maxDepth);
          row.seconds = Number(typical((game) => game.seconds).toFixed(1));
        }
      }
    }
  }
  return row;
}

function reportEndless(player, rounds) {
  const games = Array.from({ length: Math.ceil(rounds / 8) }, (_, seed) =>
    playEndless({ player, aspect: seed % 2 ? ASPECTS.phone : ASPECTS.desktop, seed }));
  const spread = (pick) => [0.1, 0.5, 0.9].map((share) => Math.round(at(games.map(pick), share))).join(' ');
  return {
    endless: player,
    'seconds 10/50/90': spread((round) => round.seconds),
    'score 10/50/90': spread((round) => round.score),
    'depth 10/50/90': spread((round) => round.maxDepth),
  };
}

if (isMainThread) {
  const rounds = Number(process.argv[2]) || 400;
  const rows = [];
  const jobs = LEVELS.length + PLAYERS.length;
  const queue = Array.from({ length: jobs }, (_, index) => index).reverse(); // the longest first
  const workers = Math.min(queue.length, Math.max(1, Math.floor(os.cpus().length * 0.6)));
  for (let i = 0; i < workers; i++) {
    const worker = new Worker(__filename, { workerData: { rounds } });
    const next = () => (queue.length ? worker.postMessage(queue.shift()) : worker.terminate());
    worker.on('message', ({ index, row }) => {
      rows[index] = row;
      next();
    });
    next();
  }
  process.on('exit', () => {
    console.table(rows.slice(0, LEVELS.length));
    console.table(rows.slice(LEVELS.length));
  });
} else {
  parentPort.on('message', (index) => {
    const { rounds } = workerData;
    const row = index < LEVELS.length
      ? report(LEVELS[index], rounds)
      : reportEndless(PLAYERS[index - LEVELS.length], rounds);
    parentPort.postMessage({ index, row });
  });
}
