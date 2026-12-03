// Track geometry check for Serpent GP: rebuild the Viper Coast circuit
// from the control points and assert the numbers the game depends on —
// lap length, the flyover crossing, the bridge ranges, the start line.
// Usage: node tools/track-check.mjs
import { createTrack } from '../game/src/track.js';
import { FIELD, ROAD_HALF, TRACK_POINTS } from '../game/src/config.js';

const track = createTrack();
const failures = [];
const check = (ok, label) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) failures.push(label);
};

const close = (a, b, tol) => Math.abs(a - b) <= tol;

// 1. The spline: 15 segments, 48 samples each.
check(track.count === 720, `720 samples (got ${track.count})`);
check(TRACK_POINTS.length === 15, `15 control points (got ${TRACK_POINTS.length})`);

// 2. Lap length: the circuit measures ~4277 px around.
check(close(track.total, 4277, 5), `lap length ${track.total.toFixed(1)} px (expect ~4277)`);

// 3. The crossing: the diagonal meets the middle straight near (651, 381).
const at = track.crossing.at;
check(close(at[0], 651.5, 2) && close(at[1], 380.7, 2),
  `crossing at (${at[0].toFixed(1)}, ${at[1].toFixed(1)}) (expect ~(651.5, 380.7))`);
check(track.crossing.under === 288, `underpass sample 288 (got ${track.crossing.under})`);
check(track.crossing.over === 641, `flyover sample 641 (got ${track.crossing.over})`);

// 4. Bridge ranges: the deck and the road below it, in sample indices.
check(track.bridge.over.from === 627 && track.bridge.over.to === 655,
  `bridge over 627..655 (got ${track.bridge.over.from}..${track.bridge.over.to})`);
check(track.bridge.under.from === 278 && track.bridge.under.to === 298,
  `bridge under 278..298 (got ${track.bridge.under.from}..${track.bridge.under.to})`);

// 5. The start line: at (180, 600), heading ~29.4 degrees.
const start = track.pointAt(0);
const startAngle = (start.angle * 180) / Math.PI;
check(close(start.x, 180, 0.5) && close(start.y, 600, 0.5),
  `start at (${start.x.toFixed(1)}, ${start.y.toFixed(1)}) (expect (180, 600))`);
check(close(startAngle, 29.4, 0.5), `start angle ${startAngle.toFixed(1)} deg (expect ~29.4)`);

// 6. The road fits the field with room to spare on every side.
let minX = Infinity;
let maxX = -Infinity;
let minY = Infinity;
let maxY = -Infinity;
for (const [x, y] of track.samples) {
  minX = Math.min(minX, x);
  maxX = Math.max(maxX, x);
  minY = Math.min(minY, y);
  maxY = Math.max(maxY, y);
}
const margin = ROAD_HALF + 20;
check(minX > margin && maxX < FIELD.width - margin,
  `road x-range ${minX.toFixed(0)}..${maxX.toFixed(0)} inside ${FIELD.width} px field`);
check(minY > margin && maxY < FIELD.height - margin,
  `road y-range ${minY.toFixed(0)}..${maxY.toFixed(0)} inside ${FIELD.height} px field`);

// 7. Sectors: 8 equal parts of the lap by distance.
check(track.sectors.length === 8, `8 sectors (got ${track.sectors.length})`);
const step = track.total / 8;
const even = track.sectors.every((s, i) => close(s, step * i, 1));
check(even, 'sectors evenly spaced by lap distance');

// 8. The nearest-sample search never jumps roads at the flyover: a point
// on the deck must resolve to the over range, a point below to the under.
const overPoint = track.pointAt(track.progressOf(641));
const underPoint = track.pointAt(track.progressOf(288));
const nearOver = track.nearest(overPoint.x, overPoint.y, 641, track.bridge.under);
const nearUnder = track.nearest(underPoint.x, underPoint.y, 288, track.bridge.over);
check(track.inBridgeOver(nearOver.index),
  `deck point resolves to bridge-over (sample ${nearOver.index})`);
check(track.inBridgeUnder(nearUnder.index),
  `underpass point resolves to bridge-under (sample ${nearUnder.index})`);

console.log(failures.length === 0 ? 'TRACK PASS' : `TRACK FAIL: ${failures.length} check(s) failed`);
process.exitCode = failures.length === 0 ? 0 : 1;
