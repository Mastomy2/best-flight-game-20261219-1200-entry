# Skyhook Archipelago

[![make.fun competition](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/Mastomy2/best-flight-game-20261219-1200-entry/rank.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/Mastomy2/best-flight-game-20261219-1200-entry/reward.svg)](https://make.fun/c/best-flight-game-20261219-1200)

A complete little flight game for the desktop browser, built for the
[make.fun best flight game bounty](https://make.fun/c/best-flight-game-20261219-1200).
You fly the Kestrel K-2, a high-wing island tourer, over a volcanic
archipelago: thread glowing sky rings, tour six landmarks, drop cargo,
then grease the landing back at Ternfield — watching fuel, stall and
sink rate the whole way.

## Play

Static files, no build step, no network. Serve the `game/` folder with
any static server, or from this repository:

```sh
node serve.ts
# open http://localhost:8080
```

Three missions: **Ring Run** (8 rings, then land), **Island Tour**
(6 landmarks), **Precision Landing** (one circuit, one touchdown).
Chase and cockpit cameras, lit instruments, a full HUD with altitude,
speed and heading, synthesised engine and wind sound.

Controls: W/S throttle, mouse (hold) or arrow keys to roll and pitch,
Q/E rudder, G gear, F flaps, B air brake, C camera, Space cargo drop,
P pause, R restart.

## Layout

- `game/` — the playable game: `index.html`, `style.css`, and ES modules
  under `game/src/` (`world`, `flight`, `render3d`, `hud`, `input`,
  `audio`, `main`), each with one job. No libraries, no assets, no
  network requests; terrain, aircraft and instruments are all drawn by
  the game's own code.
- `screenshots/` — four real renders of the game (cover, cockpit,
  ring course, final approach).
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the vendored
  `vendor/makefun-game.ts` from the competition kit.
- `serve.ts` — tiny local static server for play-testing.
- `shots.json` — the screenshot staging queries (`?shot=cover` etc.).

## License

MIT — see `LICENSE`.
