# Chain Reaction

A one-tap game for the browser. Release a single wave, and every glowing orb it touches stops and sends out a wave of its own. See how far it goes.

**[Play it in your browser](https://spaceemir.github.io/chain-reaction/)**

Made with HTML, CSS and plain JavaScript. There is nothing to install or build. All graphics and sounds are made in code, and nothing is loaded from other sites.

## How to play

1. Pick your moment and tap once. You get one wave per round, except in Endless.
2. Every orb a wave touches is set off, once, and makes its own wave.
3. The round ends when no waves are left.

Each orb scores **10 × depth × multiplier**. The orbs touched by your own wave are at depth 1, the orbs they set off are at depth 2, and so on.

| Orb | Effect | Share |
| --- | --- | --- |
| Blue | Normal wave | 48% |
| Red | Wave twice as wide | 10% |
| Green | Wave lasts longer | 14% |
| Purple | Pulls nearby orbs in | 12% |
| Gold | Worth ten times the points | 6% |
| White | Sends out three smaller waves | 10% |

**Levels:** 15 levels, each with a number of orbs to set off. Passing one opens the next, and new orb types join along the way.

**Classic:** 60 orbs of every type, for the highest score.

**Endless:** orbs keep appearing, faster and faster, and you earn a new wave every 7 seconds. You can save up to three. Orbs that arrive during a chain stay dim and sit it out. The run ends when the field holds 70 orbs.

| Action | Mouse or touch | Key |
| --- | --- | --- |
| Aim | Move the mouse, or slide a finger | Arrow keys |
| Release the wave | Click, or lift the finger | Enter |
| Pause or resume | Pause button | P, Space or Escape |
| Retry | Retry button | R |

Progress, high scores and settings are saved in the browser on your device. Sound and screen shake can be turned off in the settings. If your system asks for reduced motion, screen shake starts off and orbs do not pulse.

## Run it locally

Open `index.html` in a browser, or start any static web server in this folder:

```bash
python3 -m http.server 8000
```

## Code

| File | Purpose |
| --- | --- |
| `js/config.js` | Version, orb types, levels and all balance values |
| `js/field.js` | The orbs: spawning, movement and bouncing |
| `js/round.js` | The rules: waves, chain, score and the end of a round |
| `js/endless.js` | The extra rules of Endless mode |
| `js/store.js` | Saved progress, high scores and settings |
| `js/effects.js`, `js/painter.js` | Particles and drawing |
| `js/sound.js` | Sound effects |
| `js/screens.js`, `js/hud.js` | Menus and the numbers shown while playing |
| `js/main.js` | Frame loop, controls and everything in between |

When you change the version in `js/config.js`, change the `?v=` in `index.html` as well. A test checks that they match.

The tests and the balance report need Node.js 18 or later:

```bash
node --test tests/*.test.js
```

```bash
node tools/balance.js
```

The balance report plays every level hundreds of times with simulated players and prints how often they reach the target. For Endless it prints how long they last. Run it after changing orbs, waves or levels.

Changes in each version are listed in [CHANGELOG.md](CHANGELOG.md).
