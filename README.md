# 2:17 AM — Last Order Through the Flooded Gang

[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/adhiejoey/makefun-maze-game-20261212/rank.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/adhiejoey/makefun-maze-game-20261212/reward.svg)](https://make.fun/c/best-maze-game-20261212-1200)

Jakarta, after midnight. You are the night courier with **one parcel left**, the gang
(narrow kampung alley) is flooding from its drains, and the only way out is the
**orange gate** — chained shut. Its gold key sleeps in a dead end. Kopi, the gang cat,
pads beside you and leaves glowing paw prints toward your next objective.

A complete maze game, built for the make.fun **best maze game** bounty: a maze you can
see (house-block walls, zinc roofs, lit windows), a way out worth finding (one bold
orange gate, always lit, with a live steps-to-gate meter), a map that fills as you go
(fog-of-war minimap with % mapped), and a run that is timed and counted (clock, time,
steps, score in the HUD).

## Systems in the run

- **Rising flood** — brown water spreads corridor by corridor from three drains;
  wading slows you, the flood meter counts the % of gang drowned, and at 68% the
  district is lost. A wrong turn costs dry ground, not just time.
- **Locked gate + hidden key** — the obvious route is not enough; you must leave it
  for the farthest dead end, then cross the maze again as the water rises.
- **Kopi the guide cat** — a companion who meows and stamps paw prints along the
  shortest route to the key, then to the gate.
- **Tip parcels** — optional dead-end pickups, +150 each, all-or-nothing bonus.
- **Sprint stamina** — Shift to run, slower regen while wading.
- **Three districts** — Gang Melati (23×17), Gang Kenanga (27×19), Gang Cempaka
  (31×21): bigger gangs, faster floods, more parcels.
- **Counted finish** — win/lose screens report time, steps vs the shortest route,
  % mapped, parcels, flood at finish, score and a star rating.

## Play

Open `game/index.html` in a desktop browser (fully offline, no network, no libraries),
or serve it: `node serve.ts` then visit the printed address.

- **WASD / arrows** walk · **Shift** sprint · **click** a corridor to auto-walk
- **P** pause · **R** restart · **M** mute · **1/2/3** pick district on the title screen
- Sound is synthesized WebAudio: rain on zinc, splashing steps, Kopi's meow, the key
  jingle and the gate opening. No audio files.

## Layout

- `game/index.html` + `game/style.css` — page shell
- `game/src/maze.js` — districts, braided maze generation, BFS routes, flood distances
- `game/src/render.js` — the gang, minimap, HUD and screens (canvas, no images)
- `game/src/main.js` — state machine, movement, flood clock, scoring, screenshot poses
- `game/src/input.js` — keyboard + mouse
- `game/src/audio.js` — synthesized rain and effects
- `game/src/rng.js` — seeded randomness (a seed always builds the same gang)
- `main.ts` — Node 22 hand-in: copies `game/` + `screenshots/` out and writes the dossier
- `screenshots/` — four real renders of the game itself (`?shot=cover|title|flood|win&seed=217`)

MIT licensed. Original idea, art, sounds and names.
