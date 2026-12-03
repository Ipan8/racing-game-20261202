// One racing car: where it is, where it points, how fast it goes, and
// whether it is sliding. The car moves on a forward speed plus a sideways
// slide: while it grips, the slide dies almost at once; while it drifts,
// the slide lingers, so the car visibly travels sideways to where its nose
// points. Nothing in here draws or reads input.
import { CAR, DRIFT, ROAD_HALF } from './config.js';

// Event flags returned by step(): 1 drift started, 2 drift ended in a
// boost, 4 went off the road, 8 respawned after getting stuck.
export function createCar(track, spec, spawn) {
  const state = {
    spec,
    x: spawn.x, y: spawn.y, angle: spawn.angle,
    speed: 0, slide: 0,
    drifting: false, driftTime: 0, driftCooldown: 0, boostTimer: 0,
    offRoad: false, nearest: 0, nearestDist: 0,
    progress: spawn.progress, totalProgress: spawn.progress,
    lap: 1, sector: 0, nextLine: 1,
    finished: false, finishTime: 0,
    lapStart: 0, lastLapMs: 0, bestLapMs: 0, lapTimes: [],
    stuckTime: 0,
  };

  // Work out which stretch of road the car is on. At the flyover the two
  // roads cross, so the search skips the other road once the car is on one
  // of them — otherwise the nearest sample can jump roads mid-corner.
  function findRoad() {
    let skip = null;
    if (track.inBridgeOver(state.nearest)) skip = track.bridge.under;
    else if (track.inBridgeUnder(state.nearest)) skip = track.bridge.over;
    const found = track.nearest(state.x, state.y, state.nearest, skip);
    state.nearest = found.index;
    state.nearestDist = found.dist;
  }

  function speedStep(dt, input, boosting) {
    let top = CAR.maxSpeed;
    if (boosting) top *= CAR.boostTop;
    if (state.offRoad) top = (top / CAR.maxSpeed) * CAR.offRoadMax;
    let push = 0;
    if (input.throttle) push += CAR.accel * (boosting ? CAR.boostAccel : 1);
    if (input.brake) push -= CAR.brake;
    // Drag grows with speed; off the road it bites much harder.
    const drag = CAR.drag * (state.offRoad ? CAR.offRoadDrag : 1);
    state.speed += push * dt;
    state.speed -= state.speed * drag * dt;
    if (state.speed > top) {
      state.speed = Math.max(top, state.speed - CAR.brake * dt);
    }
    if (state.speed < -90) state.speed = -90;
    if (!input.throttle && !input.brake && Math.abs(state.speed) < 8) {
      state.speed = 0;
    }
  }

  function driftStep(dt, input) {
    const canStart = input.brake
      && Math.abs(input.steer) >= DRIFT.minSteer
      && state.speed > DRIFT.minSpeed
      && state.driftCooldown === 0;
    let events = 0;
    if (canStart && !state.drifting) {
      state.drifting = true;
      state.driftTime = 0;
      events |= 1;
    }
    if (!state.drifting) return events;
    state.driftTime += dt;
    const tooSlow = state.speed < DRIFT.minSpeed * 0.55;
    const letGo = !input.brake && Math.abs(input.steer) < 0.2;
    if (tooSlow || letGo) {
      state.drifting = false;
      state.driftCooldown = 0.4;
      if (state.driftTime >= DRIFT.minTimeForBoost) {
        state.boostTimer = CAR.boostTime;
        events |= 2;
      }
    }
    return events;
  }

  function steerStep(dt, input) {
    // Steering bites harder mid-drift: that is what holds the slide
    // through a hairpin instead of washing out wide.
    const authority = Math.max(0.35, Math.min(1, Math.abs(state.speed) / 180));
    const rate = CAR.steerRate * authority * (state.drifting ? 1.45 : 1);
    const dir = state.speed < 0 ? -1 : 1;
    state.angle += input.steer * rate * dt * dir;
  }

  function moveStep(dt, input) {
    const grip = state.drifting ? DRIFT.grip : DRIFT.gripNormal;
    state.slide *= Math.max(0, 1 - grip * dt);
    if (state.drifting) state.slide += input.steer * state.speed * 0.55 * dt;
    const fx = Math.cos(state.angle);
    const fy = Math.sin(state.angle);
    const lx = -fy;
    const ly = fx;
    state.x += (fx * state.speed + lx * state.slide) * dt;
    state.y += (fy * state.speed + ly * state.slide) * dt;
  }

  // Lap distance, unwrapped across the start line. A backwards jump bigger
  // than a hairpin means the nearest search slipped to another stretch (the
  // flyover crossing): trust a small step instead.
  function progressStep() {
    const p = track.progressOf(state.nearest);
    let delta = p - state.progress;
    if (delta < -track.total / 2) delta += track.total;
    if (delta > track.total / 2) delta -= track.total;
    if (Math.abs(delta) > 120) delta = Math.sign(delta) * 8;
    state.progress = p;
    state.totalProgress += delta;
  }

  function sectorStep(raceTime) {
    // Sectors are read from totalProgress — the clamped, unwrapped
    // distance — never from the raw nearest sample: at the flyover the
    // nearest sample can jump roads, which would skip sectors and leave
    // the lap counter stuck for a whole lap.
    const lapProgress = ((state.totalProgress % track.total) + track.total) % track.total;
    const sectorNow = Math.floor((lapProgress / track.total) * 8) % 8;
    // A lap counts only as the car CROSSES the line — not when it enters
    // the last sector, which is ~500 px early. This check runs BEFORE the
    // sector update below: crossing the line wraps the sector to 0 in the
    // same step, so checking after it would always see 0 and no lap would
    // ever count.
    const line = Math.floor(state.totalProgress / track.total);
    if (line >= state.nextLine) {
      state.nextLine = line + 1;
      if (!state.finished && state.sector === 7) {
        const lapMs = Math.round((raceTime - state.lapStart) * 1000);
        if (state.lap > 0 && lapMs > 2000) {
          state.lapTimes.push(lapMs);
          state.lastLapMs = lapMs;
          if (state.bestLapMs === 0 || lapMs < state.bestLapMs) {
            state.bestLapMs = lapMs;
          }
        }
        state.lap += 1;
        state.lapStart = raceTime;
        state.sector = 0;
      }
    }
    if (sectorNow === (state.sector + 1) % 8) state.sector = sectorNow;
  }

  // A car that sits slow off the road is put back on the road at its
  // progress, facing the right way. Without this a spun car can sit in the
  // sand forever, oscillating between braking and reversing.
  function rescueStep(dt) {
    if (state.offRoad && Math.abs(state.speed) < 45) state.stuckTime += dt;
    else state.stuckTime = 0;
    if (state.stuckTime <= 2.5) return 0;
    const point = track.pointAt(state.progress);
    state.x = point.x;
    state.y = point.y;
    state.angle = point.angle;
    state.speed = 0;
    state.slide = 0;
    state.drifting = false;
    state.nearest = point.index;
    state.stuckTime = 0;
    return 8;
  }

  // One fixed step. `input` is { steer (-1..1), throttle (0/1), brake (0/1) }.
  function step(dt, input, raceTime) {
    let events = 0;
    const wasOffRoad = state.offRoad;

    findRoad();
    state.offRoad = state.nearestDist > ROAD_HALF + 6;
    if (state.offRoad && !wasOffRoad) events |= 4;

    const boosting = state.boostTimer > 0;
    if (state.boostTimer > 0) {
      state.boostTimer = Math.max(0, state.boostTimer - dt);
    }
    if (state.driftCooldown > 0) {
      state.driftCooldown = Math.max(0, state.driftCooldown - dt);
    }

    speedStep(dt, input, boosting);
    events |= driftStep(dt, input);
    steerStep(dt, input);
    moveStep(dt, input);
    progressStep();
    sectorStep(raceTime);
    events |= rescueStep(dt);
    return events;
  }

  function reset(spawnPoint, raceTime) {
    state.x = spawnPoint.x;
    state.y = spawnPoint.y;
    state.angle = spawnPoint.angle;
    state.speed = 0;
    state.slide = 0;
    state.drifting = false;
    state.driftTime = 0;
    state.driftCooldown = 0;
    state.boostTimer = 0;
    state.offRoad = false;
    state.nearest = spawnPoint.index;
    state.nearestDist = 0;
    state.progress = spawnPoint.progress;
    state.totalProgress = spawnPoint.progress;
    state.lap = 1;
    state.sector = 0;
    state.nextLine = 1;
    state.finished = false;
    state.finishTime = 0;
    state.lapStart = raceTime;
    state.lastLapMs = 0;
    state.bestLapMs = 0;
    state.lapTimes = [];
    state.stuckTime = 0;
  }

  return { state, step, reset };
}
