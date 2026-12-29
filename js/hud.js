/* The numbers shown during a round. Touches the page only when a value changes. */
(function (root) {
  'use strict';

  const { config, orbIcon, element, count, clock } = root.ChainReaction;
  const byId = (id) => document.getElementById(id);
  const COUNT_SPEED = 11; // how fast the score catches up, per second
  const DANGER = 0.75; // how full the field is when the warning starts

  class Hud {
    constructor() {
      this.node = byId('hud');
      this.values = {};
      this.shownScore = 0;
    }

    setOpen(isOpen) {
      this.node.classList.toggle('is-open', isOpen);
      this.node.inert = !isOpen;
    }

    write(id, text) {
      if (this.values[id] === text) return;
      this.values[id] = text;
      byId(id).textContent = text;
    }

    /** @param game a level's index, 'classic' or 'endless' */
    start(game, round) {
      const isLevel = typeof game === 'number';
      this.isEndless = game === 'endless';
      this.shownScore = 0;
      this.node.classList.toggle('is-classic', game === 'classic');
      this.node.classList.toggle('is-endless', this.isEndless);
      this.node.classList.remove('is-danger', 'is-won');
      this.values.share = null;
      this.write('goal-title', isLevel ? `Level ${game + 1}` : this.isEndless ? 'Endless' : 'Classic');
      const isTouch = window.matchMedia('(pointer: coarse)').matches;
      this.write('hint-action', this.isEndless
        ? `${isTouch ? 'Tap' : 'Click'} to start. Keep the field from filling up.`
        : `${isTouch ? 'Tap' : 'Click'} once to release your wave`);

      const known = game > 0 ? config.LEVELS[game - 1].types : ['blue'];
      const news = isLevel ? config.LEVELS[game].types.filter((type) => !known.includes(type)) : [];
      byId('hint-news').replaceChildren(...news.flatMap((type) => {
        const { name, effect } = config.TYPES[type];
        return [orbIcon(type, 36), element('span', { text: `New: ${name}. ${effect}.` })];
      }));
      this.update(round, 0);
    }

    update(round, seconds) {
      const difference = round.score - this.shownScore;
      this.shownScore += difference * (1 - Math.exp(-COUNT_SPEED * seconds));
      if (Math.abs(round.score - this.shownScore) < 1) this.shownScore = round.score;
      this.write('score', count(Math.round(this.shownScore)));
      this.write('depth', count(round.maxDepth));
      this.write('waves', count(round.activeWaves));
      if (this.isEndless) this.updateEndless(round);
      else this.updateGoal(round);
      if (this.values.phase !== round.phase) {
        this.values.phase = round.phase;
        byId('hint').classList.toggle('is-gone', round.phase !== 'ready');
        document.querySelector('.chain').classList.toggle('is-idle', round.phase === 'ready');
      }
    }

    updateGoal(round) {
      const { target, activated, field } = round;
      this.write('goal-orbs', `${activated} of ${target || field.orbs.length} orbs`);
      if (this.fillBar(target ? Math.min(1, activated / target) : 0)) {
        this.node.classList.toggle('is-won', round.isWon);
      }
    }

    updateEndless(round) {
      const { limit, maxClicks } = config.ENDLESS;
      const { crowd, clicks } = round;
      this.write('goal-orbs', `Field ${crowd} of ${limit}`);
      this.write('time', clock(round.seconds));
      if (this.fillBar(crowd / limit)) this.node.classList.toggle('is-danger', crowd / limit >= DANGER);

      // One lamp per click that can be saved up. The next one fills as it charges.
      const box = byId('clicks');
      if (box.children.length !== maxClicks) {
        box.replaceChildren(...Array.from({ length: maxClicks }, () => element('i')));
      }
      const filled = clicks + (clicks < maxClicks ? round.recharging / config.ENDLESS.recharge : 0);
      const shown = Math.floor(filled * 50) / 50;
      if (this.values.clicks === shown) return;
      this.values.clicks = shown;
      [...box.children].forEach((lamp, index) => {
        const share = Math.min(1, Math.max(0, shown - index));
        lamp.style.setProperty('--share', share);
        lamp.classList.toggle('is-ready', index < clicks);
      });
      box.setAttribute('aria-label', `${clicks} of ${maxClicks} waves ready`);
    }

    /** Returns true if the bar changed. */
    fillBar(share) {
      if (this.values.share === share) return false;
      this.values.share = share;
      byId('goal-fill').style.transform = `scaleX(${share})`;
      return true;
    }
  }

  root.ChainReaction.Hud = Hud;
})(globalThis);
