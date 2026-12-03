// The driver: steers any car around the racing line. The same brain drives
// the three rivals — each with its own skill and a rubber band that keeps
// the field close — and the autopilot that stages the screenshots. It
// brakes early for corners, the fast way round a hairpin, and drifts
// through them when it is allowed to.
import { CAR, DRIFT } from './config.js';

function wrapAngle(a) {
  let d = a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function clamp(v, lo, hi) {
  if (v < lo) return lo;
  if (v > hi) return hi;
  return v;
}

// @param skill 0..1 — how close to top speed this driver aims for.
// @param lane -1..1 — sideways offset from the racing line, so cars in a
//   pack do not stack on top of each other.
// @param rubber null for the autopilot; for a rival, the player's car to
//   band to.
export function createDriver(track, car, options) {
  const skill = options.skill ?? 0.9;
  const lane = options.lane ?? 0;
  const rubber = options.rubber ?? null;
  const canDrift = options.drift ?? true;

  function drive() {
    const st = car.state;
    const progress = st.totalProgress;
    const speed = Math.abs(st.speed);

    // Look further ahead the faster we go, and aim a little off-centre on
    // our lane.
    const lookahead = 70 + speed * 0.42;
    const target = track.pointAt(progress + lookahead);
    const nx = Math.cos(target.angle + Math.PI / 2);
    const ny = Math.sin(target.angle + Math.PI / 2);
    const tx = target.x + nx * lane * 26;
    const ty = target.y + ny * lane * 26;
    const want = Math.atan2(ty - st.y, tx - st.x);
    const steer = clamp(wrapAngle(want - st.angle) * 2.4, -1, 1);

    // How sharp is the road ahead? The corner has to be read a full
    // braking distance out — at full speed that is ~400 px — or the car
    // arrives at the hairpin still doing 500 and goes wide off the road.
    const ahead = 150 + speed * 0.55;
    const curve = Math.abs(track.curvatureAhead(progress + 30, ahead));
    let targetSpeed = CAR.maxSpeed * (0.86 + skill * 0.12);
    if (curve > 0.55) targetSpeed = 195;
    else if (curve > 0.32) targetSpeed = 290;
    else if (curve > 0.16) targetSpeed = 410;
    // A finished car cruises home slowly instead of racing on.
    if (st.finished) targetSpeed = Math.min(targetSpeed, 160);

    // Rubber band: a rival far ahead of the player eases off, one far
    // behind finds a little more, so the field stays close all race.
    if (rubber !== null) {
      const gap = st.totalProgress - rubber.state.totalProgress;
      if (gap > 260) targetSpeed *= 0.93;
      else if (gap < -260) targetSpeed *= 1.07;
    }

    let throttle = 0;
    let brake = 0;
    if (st.speed < targetSpeed) throttle = 1;
    else if (st.speed > targetSpeed + 20) brake = 1;

    // Drift the hairpins: brake and steer hard while fast, then let the
    // boost carry the car out. Only when a real corner is ahead.
    const hairpin = canDrift && curve > 0.4;
    const fastEnough = st.speed > DRIFT.minSpeed;
    const steeringHard = Math.abs(steer) > DRIFT.minSteer;
    if (hairpin && fastEnough && steeringHard) {
      brake = 1;
      throttle = 0;
    }
    return { steer, throttle, brake };
  }

  return { drive };
}
