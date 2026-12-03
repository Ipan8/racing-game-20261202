// Headless race simulation for Serpent GP: drive the full race with the
// autopilot (no browser, no rendering) and report what happened — finish
// times, lap times, drift/boost/off-road counts. Usage:
//   node tools/sim.mjs [seed ...]
// Defaults to seeds 7 1 42.
import { createRace, SCREEN_RACE } from '../game/src/race.js';
import { LAPS, STEP } from '../game/src/config.js';

const seeds = process.argv.slice(2).map(Number).filter((n) => Number.isFinite(n));
if (seeds.length === 0) seeds.push(7, 1, 42);

function simulate(seed) {
  const race = createRace(seed);
  race.startCountdown();
  const countSteps = Math.round(3.2 / STEP) + 1;
  for (let i = 0; i < countSteps; i += 1) race.step({ steer: 0, throttle: 0, brake: 0 });

  const stats = [];
  for (let c = 0; c < 4; c += 1) {
    stats.push({ drift: 0, boost: 0, offRoad: 0, respawns: 0, worstBack: 0, prevTotal: race.cars[c].state.totalProgress });
  }
  const observe = () => {
    for (let c = 0; c < 4; c += 1) {
      const st = race.cars[c].state;
      const s = stats[c];
      if (st.drifting) s.drift += 1;
      if (st.boostTimer > 0) s.boost += 1;
      if (st.offRoad) s.offRoad += 1;
      const delta = st.totalProgress - s.prevTotal;
      if (delta < s.worstBack) s.worstBack = delta;
      s.prevTotal = st.totalProgress;
    }
  };

  let steps = 0;
  let clock = 0;
  const maxSteps = Math.round(150 / STEP);
  // Phase 1: the race proper, driven through race.step until the player
  // crosses the line and the screen flips to finished.
  for (; steps < maxSteps; steps += 1) {
    if (race.state.screen !== SCREEN_RACE) break;
    const ev = race.step(race.autopilot.drive());
    clock = race.state.raceTime;
    observe();
    if (ev & 8) stats[0].respawns += 1;
  }
  // Phase 2: the screen is finished, so race.step no longer advances the
  // cars — drive each car directly until every car has crossed the line,
  // to prove the rivals can finish too.
  const finishedAt = race.cars.map((c) => (c.state.finished ? c.state.finishTime : null));
  for (; steps < maxSteps; steps += 1) {
    if (finishedAt.every((t) => t !== null)) break;
    clock += STEP;
    for (let c = 0; c < 4; c += 1) {
      if (finishedAt[c] !== null) continue;
      const input = c === 0 ? race.autopilot.drive() : race.drivers[c - 1].drive();
      race.cars[c].step(STEP, input, clock);
      if (race.cars[c].state.lap > LAPS) {
        race.cars[c].state.finished = true;
        race.cars[c].state.finishTime = clock;
        finishedAt[c] = clock;
      }
    }
    observe();
  }

  const cars = race.cars.map((car, i) => ({
    car: i,
    name: car.state.spec.name,
    finished: finishedAt[i] !== null,
    finishTime: finishedAt[i] !== null ? +finishedAt[i].toFixed(2) : null,
    laps: car.state.lapTimes.map((ms) => +(ms / 1000).toFixed(2)),
    bestLap: car.state.bestLapMs ? +(car.state.bestLapMs / 1000).toFixed(2) : null,
    driftSteps: stats[i].drift,
    boostSteps: stats[i].boost,
    offRoadSteps: stats[i].offRoad,
    worstBack: +stats[i].worstBack.toFixed(1),
  }));
  return {
    seed,
    screen: race.state.screen,
    raceSeconds: +clock.toFixed(2),
    steps,
    positions: race.state.positions,
    playerPos: race.state.playerPos,
    cars,
  };
}

let failures = 0;
for (const seed of seeds) {
  const result = simulate(seed);
  console.log(`\nseed ${seed}: screen=${result.screen} race=${result.raceSeconds}s steps=${result.steps} playerPos=P${result.playerPos}`);
  for (const c of result.cars) {
    console.log(`  ${c.name}: finished=${c.finished} time=${c.finishTime} laps=[${c.laps.join(', ')}] best=${c.bestLap} drift=${c.driftSteps} boost=${c.boostSteps} offRoad=${c.offRoadSteps} worstBack=${c.worstBack}`);
  }
  const player = result.cars[0];
  const checks = [
    ['all four cars finished', result.cars.every((c) => c.finished)],
    ['all finish within ~50s', result.cars.every((c) => c.finishTime !== null && c.finishTime > 40 && c.finishTime < 55)],
    ['player drifted (>300 steps)', player.driftSteps > 300],
    // The 8 px clamp step at the flyover is by design; a real regression
    // would be far bigger. Worst backward step must stay above -20 px.
    ['no big backward jump (worst > -20 px)', result.cars.every((c) => c.worstBack > -20)],
    ['player off-road low (<400 steps)', player.offRoadSteps < 400],
  ];
  for (const [label, ok] of checks) {
    console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}`);
    if (!ok) failures += 1;
  }
}
console.log(failures === 0 ? '\nSIM PASS' : `\nSIM FAIL: ${failures} check(s) failed`);
process.exitCode = failures === 0 ? 0 : 1;
