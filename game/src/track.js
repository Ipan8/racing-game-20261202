// The Viper Coast circuit: a closed Catmull-Rom spline through TRACK_POINTS,
// sampled densely once. Everything the race needs — where the road is, how far
// along it a car is, where the flyover bridge crosses the middle straight —
// is answered from the samples. No drawing and no browser in here.
import { ROAD_HALF, SECTORS, TRACK_POINTS } from './config.js';

/** Samples per spline segment; 15 segments x 48 = 720 samples around the lap. */
const PER_SEGMENT = 48;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function distance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/**
 * Find where the track crosses itself: two samples far apart along the lap
 * but close in space. Returns the two sample indices, the later one being the
 * road on top (the flyover diagonal, which comes after the middle straight
 * in lap order).
 */
function findCrossing(points) {
  const n = points.length;
  let best = null;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 120; j < n; j += 1) {
      if (n - (j - i) < 120) continue; // the same stretch, seen the other way round
      const d = distance(points[i], points[j]);
      if (d < ROAD_HALF && (best === null || d < best.d)) best = { i, j, d };
    }
  }
  if (best === null) return null;
  const under = Math.min(best.i, best.j);
  const over = Math.max(best.i, best.j);
  return { under, over, at: points[over] };
}

export function createTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const samples = [];
  for (let s = 0; s < n; s += 1) {
    const p0 = pts[(s - 1 + n) % n];
    const p1 = pts[s];
    const p2 = pts[(s + 1) % n];
    const p3 = pts[(s + 2) % n];
    for (let k = 0; k < PER_SEGMENT; k += 1) {
      samples.push(catmull(p0, p1, p2, p3, k / PER_SEGMENT));
    }
  }
  const count = samples.length;
  // Cumulative length along the lap, in pixels; length[i] is the distance
  // from the start line to sample i.
  const length = new Array(count + 1);
  length[0] = 0;
  for (let i = 1; i <= count; i += 1) {
    length[i] = length[i - 1] + distance(samples[i - 1], samples[i % count]);
  }
  const total = length[count];

  const crossing = findCrossing(samples);
  // The bridge is the stretch of the diagonal around the crossing, the
  // underpass the stretch of the middle straight below it. Cars in the
  // underpass are drawn before the bridge deck, cars on it after.
  const bridge = { over: null, under: null };
  if (crossing !== null) {
    const half = 95; // pixels along the lap each side of the crossing
    const toIndex = (at, dir) => {
      let i = at;
      let left = half;
      while (left > 0) {
        const prev = (i + dir + count) % count;
        left -= distance(samples[i], samples[prev]);
        i = prev;
      }
      return i;
    };
    bridge.over = { from: toIndex(crossing.over, -1), to: toIndex(crossing.over, 1) };
    bridge.under = { from: toIndex(crossing.under, -1), to: toIndex(crossing.under, 1) };
  }

  function inRange(index, range) {
    if (range === null) return false;
    if (range.from <= range.to) return index >= range.from && index <= range.to;
    return index >= range.from || index <= range.to;
  }

  /** Distance along the lap (0..total) of sample `index`. */
  function progressOf(index) {
    return length[((index % count) + count) % count];
  }

  /** The sample index nearest to (x, y), searching around `hint` first.
   *  `skip` is an index range to leave out (the other road at the flyover
   *  crossing, so the search cannot jump roads there). */
  function nearest(x, y, hint, skip) {
    let bestIndex = hint | 0;
    let bestD = Infinity;
    const inSkip = (idx) => skip !== null && skip !== undefined && inRange(idx, skip);
    const scan = (from, to) => {
      for (let i = from; i < to; i += 1) {
        const idx = ((i % count) + count) % count;
        if (inSkip(idx)) continue;
        const d = distance([x, y], samples[idx]);
        if (d < bestD) {
          bestD = d;
          bestIndex = idx;
        }
      }
    };
    if (hint !== undefined && hint !== null) {
      scan(hint - 60, hint + 60);
      // A car that went far off the road may have left the window; rescan all.
      if (bestD > ROAD_HALF + 40) {
        bestD = Infinity;
        scan(0, count);
      }
    } else {
      scan(0, count);
    }
    return { index: bestIndex, dist: bestD };
  }

  /** Point + tangent at lap distance `d` (wraps around the lap). */
  function pointAt(d) {
    let dist = ((d % total) + total) % total;
    let lo = 0;
    let hi = count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (length[mid + 1] < dist) lo = mid + 1;
      else hi = mid;
    }
    const i = Math.min(lo, count - 1);
    const segLen = Math.max(length[i + 1] - length[i], 0.0001);
    const t = (dist - length[i]) / segLen;
    const a = samples[i];
    const b = samples[(i + 1) % count];
    const x = a[0] + (b[0] - a[0]) * t;
    const y = a[1] + (b[1] - a[1]) * t;
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    return { x, y, angle, index: i };
  }

  /** How sharply the road turns ahead of lap distance `d` (radians per 100 px). */
  function curvatureAhead(d, ahead) {
    const a = pointAt(d + 20).angle;
    const b = pointAt(d + ahead).angle;
    let diff = b - a;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return diff;
  }

  /** Sector boundaries: the lap split into SECTORS equal parts by distance. */
  const sectors = [];
  for (let s = 0; s < SECTORS; s += 1) sectors.push((total * s) / SECTORS);

  return {
    samples,
    count,
    total,
    length,
    bridge,
    crossing,
    sectors,
    progressOf,
    nearest,
    pointAt,
    curvatureAhead,
    inBridgeOver: (index) => inRange(index, bridge.over),
    inBridgeUnder: (index) => inRange(index, bridge.under),
  };
}
