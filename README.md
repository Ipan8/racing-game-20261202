[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Ipan8/racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Ipan8/racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

# Serpent GP — Viper Coast Circuit

A complete top-down 2D racing game built for the [make.fun best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000).
Three laps of a serpent-coil coastal circuit against three rivals, with a
flyover bridge where the track crosses itself, drift-boost hairpins, and a
field that stays close right to the finish.

## What it is

- **A track you remember:** one ribbon of asphalt coiled like a serpent
  around the Viper Coast — two hairpins, an S-curve, and a flyover where the
  diagonal crosses the middle straight on a bridge. The whole circuit fits
  on screen at once, so you always see the race, not just your car.
- **Drift-boost:** brake early into a hairpin while steering hard and the car
  slides — tyre marks, smoke, and a boost out of the corner when the drift
  ends. Corners reward braking early; flat-out everywhere is slow.
- **A field that stays close:** three rivals (Marlin, Orchid, Mantis) follow
  the racing line at different pace, with a rubber band that keeps the pack
  together for the whole race. You start last on the grid.
- **A race that means something:** 3 laps, 8 checkpoints (no corner-cutting),
  live position, lap counter, speed in km/h, best lap, race time, and a
  3-2-1-GO light start. Finish and the results panel shows your place, total
  time and best lap.

## How to play

Open `game/index.html` in desktop Chrome (or run `node serve.ts` and open
http://localhost:8080). No network, no build step, no files outside `game/`.

- Steer: `←` `→` or `A` `D`
- Accelerate: `↑` or `W`
- Brake / drift: `↓` or `S`
- Start / restart: `Space` or click
- Pause: `P` or `Esc`
- Mute: `M`

## How it is put together

- `game/src/config.js` — tuning, palette, the circuit's control points
- `game/src/track.js` — the spline, lap distance, the flyover crossing
- `game/src/car.js` — one car's physics: speed, slide, drift, boost
- `game/src/driver.js` — the AI: racing line, braking early, rubber band
- `game/src/race.js` — countdown, laps, positions, times
- `game/src/effects.js` — skid marks, smoke, dust, screen shake
- `game/src/audio.js` — synthesised engine, skid, beeps (WebAudio, no files)
- `game/src/input.js` — keyboard and pointer
- `game/src/render.js` — the coast, the road, the bridge, the cars, the HUD
- `game/src/shots.js` — the four screenshot scenes (`?shot=`)
- `game/src/main.js` — boot and the fixed-step loop
- `main.ts` — the hand-in program: copies `game/` + `screenshots/` and writes
  `dossier.json` with `vendor/makefun-game.ts`
- `screenshots/` — four renders of the game's own code (start, drift,
  flyover overtake, finish)

## Screenshots

Taken by the game's own staging (`?shot=start|drift|bridge|finish&seed=7`),
1280x720 each, straight from the canvas — never edited or composited.

## Licence

MIT — see [LICENSE](LICENSE).
