// The race: four cars, a countdown, three laps, positions and times. The
// screens are title -> countdown -> race -> finished, with pause over the
// race. Nothing here draws; render.js paints this state.
import { CARS, LAPS, STEP } from './config.js';
import { createCar } from './car.js';
import { createDriver } from './driver.js';
import { createRandom } from './random.js';
import { createTrack } from './track.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISHED = 'finished';

/** Countdown lights: 3, 2, 1, GO — 0.8 s a light. */
const COUNT_STEP = 0.8;

export function createRace(seed) {
  const random = createRandom(seed === undefined ? 1 : seed);
  const track = createTrack();
  const cars = [];
  const drivers = [];
  const gridLanes = [0.45, -0.45, 0.45, -0.45];
  const gridBack = [26, 56, 86, 116];

  function gridSpawn(slot) {
    const back = gridBack[slot];
    const point = track.pointAt(track.total - back);
    const nx = Math.cos(point.angle + Math.PI / 2);
    const ny = Math.sin(point.angle + Math.PI / 2);
    return {
      x: point.x + nx * gridLanes[slot] * 30,
      y: point.y + ny * gridLanes[slot] * 30,
      angle: point.angle,
      index: point.index,
      progress: track.total - back,
    };
  }

  for (let i = 0; i < 4; i += 1) {
    cars.push(createCar(track, CARS[i], gridSpawn(i)));
  }
  // Rivals: different skill, different lanes, banded to the player. The seed
  // Rivals: different skill, different lanes, banded to the player. They
  // brake for corners instead of drifting, so they stay on the road.
  const rivalSkills = [0.94, 0.88, 0.82].map((s) => s + (random() - 0.5) * 0.05);
  for (let i = 1; i < 4; i += 1) {
    drivers.push(createDriver(track, cars[i], {
      skill: rivalSkills[i - 1],
      lane: i === 1 ? 0.5 : i === 2 ? -0.55 : 0.15,
      rubber: cars[0],
      drift: false,
    }));
  }
  // The autopilot drives the player's car for the screenshots.
  const autopilot = createDriver(track, cars[0], { skill: 0.95, lane: 0, drift: true });

  const state = {
    screen: SCREEN_TITLE,
    countdown: 0,
    countLight: 3,
    raceTime: 0,
    positions: [0, 1, 2, 3],
    playerPos: 4,
    bestMs: 0,
    events: 0,
    driftCar: -1,
    boostCar: -1,
    offRoadCar: -1,
  };

  function reset() {
    for (let i = 0; i < 4; i += 1) cars[i].reset(gridSpawn(i), 0);
    state.screen = SCREEN_TITLE;
    state.countdown = 0;
    state.countLight = 3;
    state.raceTime = 0;
    state.positions = [0, 1, 2, 3];
    state.playerPos = 4;
    state.events = 0;
  }

  function startCountdown() {
    reset();
    state.screen = SCREEN_COUNTDOWN;
    state.countdown = 0;
    state.countLight = 3;
  }

  function sortPositions() {
    const order = [0, 1, 2, 3].sort((a, b) => {
      const ca = cars[a].state;
      const cb = cars[b].state;
      if (ca.finished && cb.finished) return ca.finishTime - cb.finishTime;
      if (ca.finished) return -1;
      if (cb.finished) return 1;
      return cb.totalProgress - ca.totalProgress;
    });
    state.positions = order;
    state.playerPos = order.indexOf(0) + 1;
  }

  function separateCars() {
    // Cheap circle push-apart so cars cannot drive through each other.
    for (let i = 0; i < 4; i += 1) {
      for (let j = i + 1; j < 4; j += 1) {
        const a = cars[i].state;
        const b = cars[j].state;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = 26;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const ux = dx / d;
          const uy = dy / d;
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
          a.speed *= 0.985;
          b.speed *= 0.985;
        }
      }
    }
  }

  /** One fixed step. `player` is { steer, throttle, brake } (ignored on the
   *  title screen). Returns event flags for the frame (see car.js). */
  function step(player) {
    state.events = 0;
    state.driftCar = -1;
    state.boostCar = -1;
    state.offRoadCar = -1;
    if (state.screen === SCREEN_COUNTDOWN) {
      state.countdown += STEP;
      const light = 3 - Math.floor(state.countdown / COUNT_STEP);
      state.countLight = light < 0 ? 0 : light;
      if (state.countdown >= COUNT_STEP * 4) {
        state.screen = SCREEN_RACE;
        state.raceTime = 0;
        for (let i = 0; i < 4; i += 1) cars[i].state.lapStart = 0;
      }
      return 0;
    }
    if (state.screen !== SCREEN_RACE) return 0;
    state.raceTime += STEP;

    // Player.
    const ev0 = cars[0].step(STEP, player, state.raceTime);
    if (ev0 & 1) state.driftCar = 0;
    if (ev0 & 2) state.boostCar = 0;
    if (ev0 & 4) state.offRoadCar = 0;
    // Rivals.
    for (let i = 1; i < 4; i += 1) {
      const ev = cars[i].step(STEP, drivers[i - 1].drive(), state.raceTime);
      if (ev & 1) state.driftCar = i;
      if (ev & 2) state.boostCar = i;
      if (ev & 4) state.offRoadCar = i;
    }
    separateCars();
    sortPositions();

    // Finish: the player crossing the line after lap 3 ends the race.
    const me = cars[0].state;
    if (!me.finished && me.lap > LAPS) {
      me.finished = true;
      me.finishTime = state.raceTime;
      state.screen = SCREEN_FINISHED;
      if (state.bestMs === 0 || me.finishTime * 1000 < state.bestMs) {
        state.bestMs = Math.round(me.finishTime * 1000);
      }
    }
    for (let i = 1; i < 4; i += 1) {
      const c = cars[i].state;
      if (!c.finished && c.lap > LAPS) {
        c.finished = true;
        c.finishTime = state.raceTime;
      }
    }
    state.events = ev0;
    return ev0;
  }

  return {
    track,
    cars,
    drivers,
    autopilot,
    state,
    reset,
    startCountdown,
    step,
    sortPositions,
  };
}
