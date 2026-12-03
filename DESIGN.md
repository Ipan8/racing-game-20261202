# Serpent GP — design notes

How the game is put together, and why each part is the way it is. This is
the working record for the Viper Coast Circuit, written alongside the code.

## The idea in one line

A top-down 2D race where the track itself is the picture: one ribbon of
asphalt coiled like a serpent around a golden-hour coast, crossing over
itself on a flyover bridge, with hairpins that reward braking early.

## The circuit

The track is a closed Catmull-Rom spline through 15 control points
(`TRACK_POINTS` in `game/src/config.js`), sampled 48 times per segment —
720 samples, about 4,277 px around. Lap order:

1. Bottom straight, east, from the start line at (180, 600).
2. Right hairpin, up the east edge.
3. Middle straight, west, at y ≈ 380.
4. Left hairpin, up the west edge.
5. Top straight, east, at y ≈ 180.
6. The diagonal back down-left to the start — crossing the middle straight
   on a flyover bridge near (651.5, 380.7).

The crossing is found numerically, not hard-coded: `track.js` looks for two
samples far apart along the lap that sit close together in space (sample
288 below, sample 641 above). The bridge deck covers samples 627–655, the
underpass 278–298. Cars in the underpass are drawn before the deck, cars on
it after — so an overtake on the bridge reads at a glance.

Why a coil, not an oval: the whole circuit fits in the 1280×720 frame, so
the cover shot is a map of the race rather than a slice of road. The
serpent shape is the identity a judge remembers after seeing one frame.

## Drift-boost

Brake (↓/S) while steering hard at speed and the car drifts: lateral slide
lingers, tyre marks and smoke appear, and if the drift lasts 0.45 s the
exit earns a 1.2 s boost. The numbers that make it work:

- `DRIFT.minSpeed` 170 — low enough that the autopilot actually drifts
  (at 300 it almost never did).
- Corner speeds 195 / 290 / 410 by how sharp the road ahead is — the
  driver brakes early, so the drift starts before the hairpin, not in it.
- Boost multiplies acceleration by 1.6 and top speed by 1.28.

Corners reward braking early; flat-out everywhere is slow. That is the
mechanic the whole game is built around.

## The field

Four cars: the player (amber Comet #7) plus three rivals (teal Marlin #12,
violet Orchid #23, green Mantis #4). Rivals follow the racing line at
different pace (skill 0.94 / 0.88 / 0.82, jittered by the race seed) with a
rubber band: a rival more than 260 px ahead of the player eases off 7%, one
more than 260 px behind finds 7% more. The pack stays close for a whole
race — in the Node sim all four finish within about 1.5 s of each other,
around 47–49 s for 3 laps.

Rivals brake for corners instead of drifting, so they stay on the road.
The autopilot (which drives the player for the screenshots) does drift,
which is why the drift shot shows the player sliding and the rivals
gripping.

## Lap counting, and the two traps

A lap counts only when the car crosses the line after visiting all 8
sectors in order. Two traps live here, both found the hard way:

1. **Sectors must be read from totalProgress** (the clamped, unwrapped
   lap distance), never from the raw nearest sample. At the flyover the
   nearest sample can jump roads, which would skip sectors and leave the
   lap counter stuck for a whole lap.
2. **The line check runs before the sector update.** Crossing the line
   wraps the sector to 0 in the same step, so checking after it would
   always see 0 and no lap would ever count.

A third trap: the nearest-sample search skips the other road once a car is
on one of the two crossing roads, or the search jumps roads mid-corner and
the car's progress jumps with it. Progress steps are clamped to 8 px when a
jump bigger than a hairpin appears — the small backward steps the sim
reports (worst −8 px) are that clamp doing its job at the flyover.

A car that sits slow off the road for 2.5 s is put back on the road at its
progress, facing the right way. Without that, a spun car could sit in the
sand forever.

## The road that wasn't there

The road is drawn by stroking a path through all 720 samples. The full
loop is called as `traceRoad(0, 0)` — and a plain `while (i !== to)`
never runs its first step for that call, so the whole road came out
invisible and only the bridge deck showed. The fix is a do-while: the
first step always runs. Found from a screenshot, not from the code.

## Rendering

- Full-track view, 1280×720, scaled to the window. The HUD sits in the
  corners, off the road: LAP and position top-left, race time top-centre,
  best lap top-right, speed bottom-right, standings bottom-left.
- Golden-hour palette: sand `#e9d6a4`, sea `#2fa8a0`, grass `#7fb069`,
  asphalt `#3b404c`. Bright on purpose — a dark cover loses.
- The bridge is a lighter deck with yellow rail posts, plus a soft shadow
  offset (12, 14) so the crossing reads as height, not a junction.
- Cars are told apart by silhouette (nose length) as well as colour.
  The player's car wears a small gold ring.
- Juice: skid marks, smoke, dust, boost flames, trauma-based screen shake
  (shake = trauma squared). Sound is synthesised WebAudio — engine,
  skid, beeps — no sound files.

## Screenshots

Four staged scenes, all gameplay, all bright, all from the game's own
code with `?shot=…&seed=7`:

1. `1-start.jpg` — launching off the line, the full coil in frame.
2. `2-drift.jpg` — the player mid-drift at the right hairpin, DRIFT!
   on the HUD, rivals close behind.
3. `3-bridge.jpg` — the player overtaking on the flyover, BOOST! on
   the HUD, a rival passing underneath.
4. `4-finish.jpg` — lap 3/3, P1, approaching the checkered line.

Each scene plays the real rules forward with the autopilot and stops at
the right moment (drift: run until actually drifting, then hold ~0.6 s;
bridge: wait for the flyover with a rival within −300..+400 px;
finish: stop 300 px short of the line, not on the results panel).

## Verification

- `node tools/sim.mjs 7 1 42` — headless races: all four cars finish
  in ~47–49 s, laps ~15–16 s, player drift ~470–500 steps, no backward
  jump bigger than the 8 px flyover clamp.
- `node tools/playtest.mjs` — real keyboard input in headless Chromium:
  the race finishes (57.7 s, seed 7), max 246 km/h, drift seen, no page
  errors.
- `node tools/shots.mjs` — captures the four screenshots, 1280×720
  JPEG, each under 256 KiB.
- `node tools/track-check.mjs` — the geometry numbers in this file.
- `node tools/verify.mjs` — hand-in checks: file counts and sizes,
  screenshot caps, vendored kit file untouched, dossier byte-identical
  across two `main.ts` runs (deterministic).
- `main.ts` — the hand-in program: copies `game/` + `screenshots/` and
  writes `dossier.json` with the kit's `vendor/makefun-game.ts`.
