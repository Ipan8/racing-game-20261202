// The Viper Coast circuit: a closed Catmull-Rom spline through the control
// points, sampled once into a dense ribbon of points. Every question the
// race asks — where is the road, how far along the lap is this car, where
// does the track cross itself — is answered from those samples. No drawing
// happens here, and nothing here touches the browser.
import { ROAD_HALF, SECTORS, TRACK_POINTS } from './config.js';

// How finely each spline segment is sampled: 15 segments times 48 gives
// 720 points around the lap.
const PER_SEGMENT = 48;

// The standard Catmull-Rom blend of four control points at parameter t.
function blendPoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const mix = (a, b, c, d) => 0.5 * (
    2 * b + (-a + c) * t
    + (2 * a - 5 * b + 4 * c - d) * t2
    + (-a + 3 * b - 3 * c + d) * t3
  );
  return [mix(p0[0], p1[0], p2[0], p3[0]), mix(p0[1], p1[1], p2[1], p3[1])];
}

function gap(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function wrap(i, n) {
  return ((i % n) + n) % n;
}

// Where the track crosses itself: two samples far apart along the lap that
// sit close together in space. Of the pair, the later one in lap order is
// the road on top — the flyover diagonal, which comes after the middle
// straight.
function findCrossing(pts) {
  const n = pts.length;
  let best = null;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 120; j < n; j += 1) {
      if (n - (j - i) < 120) continue; // same stretch, seen the other way
      const d = gap(pts[i], pts[j]);
      if (d < ROAD_HALF && (best === null || d < best.d)) best = { i, j, d };
    }
  }
  if (best === null) return null;
  const under = Math.min(best.i, best.j);
  const over = Math.max(best.i, best.j);
  return { under, over, at: pts[over] };
}

export function createTrack() {
  const controls = TRACK_POINTS;
  const n = controls.length;
  const samples = [];
  for (let s = 0; s < n; s += 1) {
    const p0 = controls[wrap(s - 1, n)];
    const p1 = controls[s];
    const p2 = controls[wrap(s + 1, n)];
    const p3 = controls[wrap(s + 2, n)];
    for (let k = 0; k < PER_SEGMENT; k += 1) {
      samples.push(blendPoint(p0, p1, p2, p3, k / PER_SEGMENT));
    }
  }
  const count = samples.length;

  // length[i]: distance from the start line to sample i, in pixels.
  const length = new Array(count + 1);
  length[0] = 0;
  for (let i = 1; i <= count; i += 1) {
    length[i] = length[i - 1] + gap(samples[i - 1], samples[i % count]);
  }
  const total = length[count];

  const crossing = findCrossing(samples);
  // The bridge is the stretch of diagonal around the crossing; the
  // underpass is the stretch of middle straight below it. Cars in the
  // underpass are drawn before the deck, cars on the bridge after it.
  const bridge = { over: null, under: null };
  if (crossing !== null) {
    // Pixels along the lap each side of the crossing.
    const reach = 95;
    const walk = (start, dir) => {
      let i = start;
      let left = reach;
      while (left > 0) {
        const next = wrap(i + dir, count);
        left -= gap(samples[i], samples[next]);
        i = next;
      }
      return i;
    };
    bridge.over = { from: walk(crossing.over, -1), to: walk(crossing.over, 1) };
    bridge.under = { from: walk(crossing.under, -1), to: walk(crossing.under, 1) };
  }

  function inRange(index, range) {
    if (range === null) return false;
    if (range.from <= range.to) return index >= range.from && index <= range.to;
    return index >= range.from || index <= range.to;
  }

  // Lap distance (0..total) of a sample index.
  function progressOf(index) {
    return length[wrap(index, count)];
  }

  // Nearest sample to (x, y). The search starts near `hint` — a car moves
  // only a few samples per step — and `skip` is a sample range to leave
  // out: the other road at the flyover, so the search cannot jump roads
  // there.
  function nearest(x, y, hint, skip) {
    let bestIndex = hint | 0;
    let bestDist = Infinity;
    const skipped = (idx) => skip !== null && skip !== undefined && inRange(idx, skip);
    const sweep = (from, to) => {
      for (let i = from; i < to; i += 1) {
        const idx = wrap(i, count);
        if (skipped(idx)) continue;
        const d = gap([x, y], samples[idx]);
        if (d < bestDist) { bestDist = d; bestIndex = idx; }
      }
    };
    if (hint !== undefined && hint !== null) {
      sweep(hint - 60, hint + 60);
      // A car that went far off the road may have left the window entirely.
      if (bestDist > ROAD_HALF + 40) {
        bestDist = Infinity;
        sweep(0, count);
      }
    } else {
      sweep(0, count);
    }
    return { index: bestIndex, dist: bestDist };
  }

  // The road point and heading at lap distance `d` (wraps past the line).
  function pointAt(d) {
    const target = ((d % total) + total) % total;
    let lo = 0;
    let hi = count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (length[mid + 1] < target) lo = mid + 1;
      else hi = mid;
    }
    const i = Math.min(lo, count - 1);
    const segLen = Math.max(length[i + 1] - length[i], 0.0001);
    const t = (target - length[i]) / segLen;
    const a = samples[i];
    const b = samples[(i + 1) % count];
    return {
      x: a[0] + (b[0] - a[0]) * t,
      y: a[1] + (b[1] - a[1]) * t,
      angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
      index: i,
    };
  }

  // How much the road's heading changes between just ahead and `ahead`
  // pixels out — the number the driver brakes by, in radians per 100 px.
  function curvatureAhead(d, ahead) {
    const nearAngle = pointAt(d + 20).angle;
    const farAngle = pointAt(d + ahead).angle;
    let diff = farAngle - nearAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return diff;
  }

  // Sector boundaries: the lap cut into SECTORS equal parts by distance.
  const sectors = [];
  for (let s = 0; s < SECTORS; s += 1) sectors.push((total * s) / SECTORS);

  return {
    samples, count, total, length, bridge, crossing, sectors,
    progressOf, nearest, pointAt, curvatureAhead,
    inBridgeOver: (index) => inRange(index, bridge.over),
    inBridgeUnder: (index) => inRange(index, bridge.under),
  };
}
