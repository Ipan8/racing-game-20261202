// The screenshot scenes behind ?shot=start|drift|bridge|finish. Each one
// plays the real rules forward from a fresh race for a fixed number of steps,
// steered by the autopilot, so the frame is what a short game really looks
// like and the same seed always gives the same frame.
import { STEP } from './config.js';
import {
  SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_RACE,
} from './race.js';

/** Steps of racing after GO before the start scene is taken (cars launching). */
const START_STEPS = Math.round(2.6 / STEP);
/** Longest a staged race may run while waiting for its moment. */
const MAX_STEPS = Math.round(240 / STEP);

function runRace(race, steps, driver) {
  race.startCountdown();
  // Step through the countdown (3.2 s), then the race.
  const countSteps = Math.round(3.2 / STEP) + 1;
  for (let i = 0; i < countSteps; i += 1) race.step({ steer: 0, throttle: 0, brake: 0 });
  for (let i = 0; i < steps; i += 1) {
    if (race.state.screen !== SCREEN_RACE) break;
    race.step(driver.drive());
  }
}

/**
 * Set `race` to the named scene and return the screen to draw over it.
 * Scenes: start (launching off the line), drift (a hairpin slide),
 * bridge (overtaking on the flyover), finish (crossing the line on lap 3).
 */
export function stageShot(name, race) {
  race.reset();
  const autopilot = race.autopilot;
  if (name === 'start') {
    runRace(race, START_STEPS, autopilot);
    return { screen: race.state.screen };
  }
  if (name === 'drift') {
    // Run until the player is actually mid-drift through a hairpin, then
    // hold a few steps so the slide is visible. (A fixed 15.5 s caught the
    // cars at the start line, half hidden behind the standings panel.)
    race.startCountdown();
    const countSteps = Math.round(3.2 / STEP) + 1;
    for (let i = 0; i < countSteps; i += 1) race.step({ steer: 0, throttle: 0, brake: 0 });
    for (let i = 0; i < MAX_STEPS; i += 1) {
      if (race.state.screen !== SCREEN_RACE) break;
      race.step(autopilot.drive());
      const me = race.cars[0].state;
      if (me.drifting && Math.abs(me.speed) > 200 && race.state.raceTime > 2) {
        // Hold ~0.6 s into the slide so the skid marks and smoke are
        // visible in the frame — 0.2 s left the drift unreadable.
        for (let j = 0; j < 36; j += 1) race.step(autopilot.drive());
        break;
      }
    }
    return { screen: race.state.screen };
  }
  if (name === 'bridge') {
    race.startCountdown();
    const countSteps = Math.round(3.2 / STEP) + 1;
    for (let i = 0; i < countSteps; i += 1) race.step({ steer: 0, throttle: 0, brake: 0 });
    // Run until the player is on the flyover with a rival right behind —
    // the overtake the cover promises. The window is wide on purpose: the
    // bridge is only ~30 samples of the lap, so a tight gap window can
    // miss all three crossings and the scene would fall through to the
    // finish panel. If the race still ends first, take the first bridge
    // crossing of a fresh run instead of the finish screen.
    for (let i = 0; i < MAX_STEPS; i += 1) {
      if (race.state.screen !== SCREEN_RACE) break;
      race.step(autopilot.drive());
      const me = race.cars[0].state;
      if (race.track.inBridgeOver(me.nearest)) {
        let nearestGap = Infinity;
        for (let c = 1; c < 4; c += 1) {
          const gap = me.totalProgress - race.cars[c].state.totalProgress;
          if (Math.abs(gap) < Math.abs(nearestGap)) nearestGap = gap;
        }
        if (nearestGap > -300 && nearestGap < 400) break;
      }
    }
    if (race.state.screen !== SCREEN_RACE) {
      race.reset();
      race.startCountdown();
      for (let i = 0; i < countSteps; i += 1) race.step({ steer: 0, throttle: 0, brake: 0 });
      for (let i = 0; i < MAX_STEPS; i += 1) {
        if (race.state.screen !== SCREEN_RACE) break;
        race.step(autopilot.drive());
        if (race.track.inBridgeOver(race.cars[0].state.nearest)) break;
      }
    }
    return { screen: race.state.screen };
  }
  // finish: run the whole race and stop just before the line on lap 3 —
  // the car crossing the checkers, not the result panel. (The panel covers
  // the middle of the track and reads as a text screen; the pre-finish
  // frame shows the race itself.) Stop 300 px short: the line sits under
  // the standings panel, so a car right on it is half hidden behind it.
  race.startCountdown();
  const countSteps = Math.round(3.2 / STEP) + 1;
  for (let i = 0; i < countSteps; i += 1) race.step({ steer: 0, throttle: 0, brake: 0 });
  const finishLine = 4 * race.track.total - 300;
  for (let i = 0; i < MAX_STEPS; i += 1) {
    if (race.state.screen !== SCREEN_RACE) break;
    race.step(autopilot.drive());
    if (race.cars[0].state.totalProgress >= finishLine) break;
  }
  return { screen: race.state.screen };
}
