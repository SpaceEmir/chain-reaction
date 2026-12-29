/* Menus and windows: one is open at a time, or none while a round is played. */
(function (root) {
  'use strict';

  const { config, orbIcon } = root.ChainReaction;
  const byId = (id) => document.getElementById(id);
  const count = (number) => number.toLocaleString('en-US');
  /** 154 seconds is shown as 2:34 */
  const clock = (seconds) =>
    `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

  /** How strongly the field is darkened behind each screen */
  const SCRIM = { menu: 'menu', result: 'light' };

  function element(tag, { text, className, children = [] } = {}) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    node.append(...children);
    return node;
  }

  function fillList(list, rows) {
    list.replaceChildren(...rows.map(([label, value]) =>
      element('div', { children: [element('dt', { text: label }), element('dd', { text: value })] })));
  }

  class Screens {
    /** @param onAction called with the name of a pressed button, such as 'retry' */
    constructor(store, { onAction, onLevel }) {
      this.store = store;
      this.onLevel = onLevel;
      this.current = null;
      this.parents = []; // where Back leads
      this.countFrame = 0;
      document.addEventListener('click', (event) => {
        const button = event.target.closest('button');
        if (!button) return;
        if (button.dataset.open) this.open(button.dataset.open, { isChild: true });
        else if ('back' in button.dataset) this.back();
        else if (button.dataset.action) onAction(button.dataset.action);
      });
      byId('orb-list').append(...Object.entries(config.TYPES).map(([type, { name, effect }]) =>
        element('li', { children: [orbIcon(type, 40), element('strong', { text: name }), element('span', { text: effect })] })));
      byId('recharge').textContent = config.ENDLESS.recharge;
      byId('version').textContent = `v${config.VERSION}`;
    }

    /** Opens a screen, or closes the open one with null. */
    open(id, { isChild = false } = {}) {
      if (isChild) this.parents.push(this.current);
      else this.parents = [];
      this.show(id);
    }

    back() {
      if (this.parents.length) this.show(this.parents.pop());
    }

    get canGoBack() {
      return this.parents.length > 0;
    }

    show(id) {
      cancelAnimationFrame(this.countFrame);
      if (this.current) {
        const old = byId(this.current);
        old.classList.remove('is-open');
        old.inert = true;
      }
      this.current = id;
      byId('scrim').dataset.level = id ? SCRIM[id] || 'full' : 'none';
      if (!id) return;
      this.store.reload(); // another tab may have made progress
      if (id === 'menu') this.fillMenu();
      if (id === 'levels') this.fillLevels();
      if (id === 'records') this.fillRecords();
      const screen = byId(id);
      screen.inert = false;
      screen.scrollTop = 0;
      screen.classList.add('is-open');
      const first = screen.querySelector('[data-focus]:not([hidden])');
      // Not on page load, where it would show a focus ring nobody asked for.
      const hasInteracted = !navigator.userActivation || navigator.userActivation.hasBeenActive;
      if (first && hasInteracted) first.focus({ preventScroll: true });
    }

    fillMenu() {
      const { store } = this;
      byId('play').textContent = `Play level ${store.nextLevel + 1}`;
      byId('play').dataset.action = 'play';
    }

    fillLevels() {
      const { store } = this;
      byId('level-grid').replaceChildren(...config.LEVELS.map(({ target }, index) => {
        const { passed, best } = store.state.levels[index];
        const isUnlocked = store.isUnlocked(index);
        const isNext = index === store.nextLevel && !passed;
        const button = element('button', {
          className: passed ? 'is-passed' : isNext ? 'is-next' : '',
          children: [
            element('strong', { text: index + 1 }),
            element('span', { text: `${target} orbs` }),
            element('span', {
              className: 'level-best',
              text: !isUnlocked ? 'Locked' : passed ? `✓ ${count(best)}` : best ? count(best) : 'Open',
            }),
          ],
        });
        button.type = 'button';
        button.disabled = !isUnlocked;
        const state = !isUnlocked ? 'locked' : passed ? `passed, best score ${best}` : 'not passed yet';
        button.setAttribute('aria-label', `Level ${index + 1}, target ${target} orbs, ${state}`);
        if (index === store.nextLevel) button.dataset.focus = '';
        button.addEventListener('click', () => this.onLevel(index));
        return element('li', { children: [button] });
      }));
    }

    fillRecords() {
      const { stats, levels, highScores, endlessScores } = this.store.state;
      fillList(byId('stats'), [
        ['Best chain depth', count(stats.bestDepth)],
        ['Most orbs with one click', count(stats.mostOrbs)],
        ['Levels passed', `${levels.filter((level) => level.passed).length} of ${levels.length}`],
        ['Rounds played', count(stats.rounds)],
        ['Orbs set off', count(stats.totalOrbs)],
      ]);
      this.fillScores('high-scores', 'Classic', highScores, [
        ['Score', (entry) => count(entry.score)],
        ['Orbs', (entry) => count(entry.orbs)],
        ['Depth', (entry) => count(entry.depth)],
      ]);
      this.fillScores('endless-scores', 'Endless', endlessScores, [
        ['Score', (entry) => count(entry.score)],
        ['Time', (entry) => clock(entry.seconds)],
        ['Depth', (entry) => count(entry.depth)],
      ]);
    }

    fillScores(id, name, scores, columns) {
      const box = byId(id);
      if (!scores.length) {
        box.replaceChildren(element('p', { className: 'note', text: `Play ${name} to set your first score.` }));
        return;
      }
      const cells = (tag, values) => element('tr', { children: values.map((text) => element(tag, { text })) });
      box.replaceChildren(element('table', {
        className: 'score-table',
        children: [
          element('thead', { children: [cells('th', columns.map(([label]) => label))] }),
          element('tbody', { children: scores.map((entry) => cells('td', columns.map(([, read]) => read(entry)))) }),
        ],
      }));
    }

    /** @param game a level's index, 'classic' or 'endless' */
    showResult(game, round, { previous, isBest }) {
      const isLevel = typeof game === 'number';
      const isEndless = game === 'endless';
      const isPassed = isLevel && round.isWon;
      const isLast = isLevel && game === config.LEVELS.length - 1;
      const missing = round.target - round.activated;
      byId('result').classList.toggle('is-passed', isPassed);

      let title = isEndless ? 'The field is full' : 'Chain over';
      if (isLevel) title = isPassed ? `Level ${game + 1} passed` : `Level ${game + 1} not passed`;
      byId('result-title').textContent = title;

      let line = round.activated === 0 ? 'Your wave did not touch any orbs.' : '';
      if (isPassed && isLast) line = 'That was the last level. Classic is waiting.';
      else if (isPassed) line = `Level ${game + 2} is open.`;
      else if (isLevel && round.activated > 0) line = `${missing} more ${missing === 1 ? 'orb' : 'orbs'} needed.`;
      byId('result-line').textContent = line;
      byId('result-line').hidden = !line;

      const best = byId('result-best');
      best.classList.toggle('is-new', isBest);
      best.textContent = isBest ? 'New best score' : `Best score ${count(previous)}`;
      best.hidden = !isBest && previous === 0;

      fillList(byId('result-stats'), [
        ...(isEndless ? [['Time', clock(round.seconds)]] : []),
        ['Orbs set off', isLevel || isEndless ? count(round.activated) : `${round.activated} of ${round.field.orbs.length}`],
        ...(isLevel ? [['Target', count(round.target)]] : []),
        [isEndless ? 'Best chain depth' : 'Chain depth', count(round.maxDepth)],
      ]);

      const next = byId('result-next');
      const retry = byId('result-retry');
      const leave = byId('result-leave');
      next.hidden = !isPassed;
      next.textContent = isLast ? 'Play Classic' : 'Next level';
      retry.textContent = isLevel ? 'Retry' : 'Play again';
      retry.classList.toggle('primary', !isPassed);
      next.toggleAttribute('data-focus', isPassed);
      retry.toggleAttribute('data-focus', !isPassed);
      leave.textContent = isLevel ? 'All levels' : 'Main menu';
      leave.dataset.action = isLevel ? 'levels' : 'menu';

      this.open('result');
      this.countUp(byId('result-score'), round.score);
    }

    countUp(node, value) {
      const start = performance.now();
      const length = value > 0 ? 700 : 0;
      const step = (now) => {
        const progress = length ? Math.min(1, Math.max(0, (now - start) / length)) : 1;
        node.textContent = count(Math.round(value * (1 - (1 - progress) ** 3)));
        if (progress < 1) this.countFrame = requestAnimationFrame(step);
      };
      step(start);
    }
  }

  Object.assign(root.ChainReaction, { Screens, element, count, clock });
})(globalThis);
