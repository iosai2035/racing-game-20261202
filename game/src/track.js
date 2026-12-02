// The circuit: a closed Catmull-Rom spline through the control points, sampled
// into a dense polyline the cars, the renderer and the lap rules all share.
// Every point on the loop knows its arc position s (0..1 round the lap), its
// tangent, and its left/right normal, so a car can ask "where am I on the
// track?" and the renderer can paint kerbs, the start line and the boost pads.

import { BOOST_S, CHECKPOINT_S, TRACK_POINTS, TRACK_WIDTH } from './config.js';
import { range } from './random.js';

const SAMPLES_PER_SPAN = 24;

/** One Catmull-Rom point between p1 and p2, with p0 and p3 as neighbours. */
function catmullRom(p0, p1, p2, p3, t) {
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
 * Build the sampled loop. Returns the samples (each {x, y, s, tx, ty, nx, ny}),
 * the total length, the start pose, the checkpoint fractions and the boost pads.
 */
export function buildTrack(random) {
  const points = TRACK_POINTS;
  const count = points.length;
  const raw = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];
    for (let j = 0; j < SAMPLES_PER_SPAN; j += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, j / SAMPLES_PER_SPAN));
    }
  }
  // Arc lengths, so s is distance round the lap, not control-point index.
  const cum = [0];
  for (let i = 1; i <= raw.length; i += 1) {
    cum.push(cum[i - 1] + distance(raw[i - 1], raw[i % raw.length]));
  }
  const total = cum[raw.length];
  const samples = raw.map((p, i) => {
    const next = raw[(i + 1) % raw.length];
    const dx = next[0] - p[0];
    const dy = next[1] - p[1];
    const len = Math.hypot(dx, dy) || 1;
    return {
      x: p[0], y: p[1], s: cum[i] / total,
      tx: dx / len, ty: dy / len,
      nx: -dy / len, ny: dx / len,
    };
  });
  const start = samples[0];
  const startAngle = Math.atan2(start.ty, start.tx);
  const boosts = BOOST_S.map((s) => {
    const at = sampleAt(samples, s);
    return { x: at.x, y: at.y, angle: Math.atan2(at.ty, at.tx), s };
  });
  const checkpoints = CHECKPOINT_S.map((s) => ({ s, ...sampleAt(samples, s) }));
  return {
    samples, total, width: TRACK_WIDTH, start, startAngle, boosts, checkpoints,
    scenery: scatterScenery(random, samples),
  };
}

/** The sample nearest arc fraction s (linear scan; the loop is small). */
export function sampleAt(samples, s) {
  const target = ((s % 1) + 1) % 1;
  let best = samples[0];
  let bestGap = 2;
  for (const sample of samples) {
    const gap = Math.abs(sample.s - target);
    const wrapped = Math.min(gap, 1 - gap);
    if (wrapped < bestGap) { bestGap = wrapped; best = sample; }
  }
  return best;
}

/**
 * The nearest sample to (x, y), searching a window around `hint` (the caller's
 * last known index) and widening only if the car has jumped. Returns the index.
 */
export function nearestSampleIndex(track, x, y, hint) {
  const samples = track.samples;
  const n = samples.length;
  let best = hint;
  let bestD = Infinity;
  const window = 60;
  for (let k = -window; k <= window; k += 1) {
    const i = (hint + k + n) % n;
    const d = (samples[i].x - x) ** 2 + (samples[i].y - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  // The window only fails after a teleport; then fall back to a full scan.
  if (bestD > 400 * 400) {
    for (let i = 0; i < n; i += 1) {
      const d = (samples[i].x - x) ** 2 + (samples[i].y - y) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  return best;
}

/** True when (x, y) is on the tarmac (within half the track width of the line). */
export function onTrack(track, x, y, hint) {
  const i = nearestSampleIndex(track, x, y, hint);
  const s = track.samples[i];
  return { on: Math.hypot(s.x - x, s.y - y) <= track.width / 2, index: i };
}

/** Palms, grandstands and cliff rocks, placed off the tarmac and seeded. */
function scatterScenery(random, samples) {
  const palms = [];
  const rocks = [];
  const stands = [];
  const n = samples.length;
  for (let i = 0; i < n; i += 8) {
    const s = samples[i];
    const side = random() < 0.5 ? -1 : 1;
    const off = range(random, 130, 390);
    const x = s.x + s.nx * side * off;
    const y = s.y + s.ny * side * off;
    if (x < 60 || y < 60 || x > 2540 || y > 1740) continue;
    // Keep the scenery clear of the track itself.
    let clear = true;
    for (let k = -6; k <= 6; k += 1) {
      const t = samples[(i + k + n) % n];
      if (Math.hypot(t.x - x, t.y - y) < 120) { clear = false; break; }
    }
    if (!clear) continue;
    if (random() < 0.55) palms.push({ x, y, lean: range(random, -0.3, 0.3), size: range(random, 0.8, 1.3) });
    else rocks.push({ x, y, size: range(random, 0.7, 1.6) });
  }
  // Two grandstands watch the start straight from the outside of the first bend.
  for (const [sValue, side] of [[0.02, 1], [0.97, 1]]) {
    const at = sampleAt(samples, sValue);
    stands.push({
      x: at.x + at.nx * side * 210,
      y: at.y + at.ny * side * 210,
      angle: Math.atan2(at.ty, at.tx),
    });
  }
  return { palms, rocks, stands };
}
