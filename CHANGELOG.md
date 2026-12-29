# Changelog

All notable changes to Chain Reaction are recorded here.

## [0.7.0] - 2026-12-29

### Added

- Endless mode: orbs keep appearing, faster and faster, and a new click is earned every 7 seconds. Up to three can be saved. The run ends when the field is full.
- Lamps show the clicks you have saved, and an arc around the pointer shows the next one charging.
- A red glow warns when the field is nearly full.
- Endless high scores with the time you lasted.

### Changed

- "Most orbs in a round" is now "Most orbs with one click", and Endless does not count towards it.

## [0.6.0] - 2026-12-29

### Added

- Neon look: glowing rings, energy arcs, particles, shock rings and score numbers that rise from each orb.
- Subtle screen shake and sound effects, with a setting to turn off each one. Notes rise with chain depth.
- Main menu with a live chain behind it, and smooth transitions between menus.
- Each orb type has its own outline, so types can be told apart without color.
- Keyboard aiming, and aiming by sliding a finger.

### Changed

- All glows are drawn once and reused, so large chains stay smooth. Slow devices drop the finest details automatically.

## [0.5.0] - 2026-12-29

### Added

- Scoring: 10 × chain depth × orb multiplier.
- Classic mode with a list of the five best scores.
- 15 levels with targets, each opened by passing the one before.
- Retry, saved best scores, and statistics such as the best chain depth.
- Balance report that plays every level with simulated players.

## [0.4.0] - 2026-12-29

### Added

- Six orb types: blue, red, green, purple, gold and white.
- Every round gets each type's fair share of orbs, rounded up or down at random.

## [0.3.0] - 2026-12-29

### Added

- Chain reaction: an orb touched by a wave stops and makes its own wave, once.
- Chain depth, orbs set off and active waves are counted. The round ends when no waves are left.

### Changed

- The field covers the same area on every screen, so rounds are equally hard on phones and desktops.
- The simulation runs in fixed steps, so a chain does not depend on the frame rate.

## [0.2.0] - 2026-12-29

### Added

- One click or tap per round releases a wave that expands, holds, contracts and disappears.
- Waves detect the orbs they touch.

## [0.1.0] - 2026-12-29

### Added

- Dark canvas that fills the window, with 60 glowing energy orbs moving in random directions.
- Movement based on elapsed time, so orbs travel at the same speed at any frame rate.
- Orbs bounce off the edges of the screen and flash briefly when they do.
- Resizing the window keeps the orbs' layout and scales their size and speed.
- Pause and restart, with buttons and keys.
- All graphics are drawn in code.
