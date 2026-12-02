// The ridge circuit: a closed Catmull-Rom spline through the control
// points, sampled into a dense centreline. Everything about a lap —
// distance, gates, the start line, the racing line — is measured along
// those samples, so lap counting is a distance count, not a trigger zone
// a car could skip by cutting a corner.
import { TRACK_HALF_WIDTH, TRACK_POINTS, TRACK_SAMPLES } from './config.js';
import { range } from './random.js';

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export function createTrack(random) {
  const points = TRACK_POINTS;
  const n = points.length;
  const samples = [];
  const perSegment = Math.floor(TRACK_SAMPLES / n);
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let j = 0; j < perSegment; j += 1) {
      const t = j / perSegment;
      samples.push({ x: catmull(p0[0], p1[0], p2[0], p3[0], t), y: catmull(p0[1], p1[1], p2[1], p3[1], t) });
    }
  }
  const count = samples.length;
  // Tangents, cumulative distance along the loop, and the world bounds.
  let length = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < count; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const seg = Math.hypot(dx, dy);
    a.tx = dx / seg;
    a.ty = dy / seg;
    a.s = length;
    length += seg;
    a.nx = -a.ty;
    a.ny = a.tx;
    minX = Math.min(minX, a.x);
    minY = Math.min(minY, a.y);
    maxX = Math.max(maxX, a.x);
    maxY = Math.max(maxY, a.y);
  }
  const spacing = length / count;

  // Four gates, one per quarter of the lap: a lap only counts after the car
  // has passed each gate in order, so cutting across the infield earns nothing.
  const gates = [0.25, 0.5, 0.75].map((f) => Math.floor(count * f));

  // Scenery: trees and bushes scattered on the grass, never on the asphalt.
  // Seeded, so the same seed draws the same hillside every time.
  const trees = [];
  const bushes = [];
  for (let tries = 0; tries < 900 && trees.length < 90; tries += 1) {
    const x = range(random, minX - 60, maxX + 60);
    const y = range(random, minY - 60, maxY + 60);
    if (nearestSample(samples, count, x, y).dist < TRACK_HALF_WIDTH + 46) continue;
    trees.push({ x, y, r: range(random, 13, 24), shade: random() });
  }
  for (let tries = 0; tries < 600 && bushes.length < 70; tries += 1) {
    const x = range(random, minX - 40, maxX + 40);
    const y = range(random, minY - 40, maxY + 40);
    if (nearestSample(samples, count, x, y).dist < TRACK_HALF_WIDTH + 26) continue;
    bushes.push({ x, y, r: range(random, 5, 10) });
  }

  return {
    samples, count, length, spacing, gates,
    bounds: { minX, minY, maxX, maxY },
    halfWidth: TRACK_HALF_WIDTH,
    trees, bushes,
  };
}

/** The nearest centreline sample to (x, y), with its distance. Brute force: 720 samples is cheap. */
export function nearest(track, x, y) {
  return nearestSample(track.samples, track.count, x, y);
}

function nearestSample(samples, count, x, y) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < count; i += 1) {
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

/** Signed distance along the loop from sample a to sample b, in [-count/2, count/2]. */
export function sampleDelta(track, from, to) {
  let d = to - from;
  const half = track.count / 2;
  if (d > half) d -= track.count;
  else if (d < -half) d += track.count;
  return d;
}

/** A point on the centreline, `ahead` samples past `index`, plus a lateral offset. */
export function pointAhead(track, index, ahead, lateral) {
  const s = track.samples[(index + ahead + track.count) % track.count];
  return { x: s.x + s.nx * lateral, y: s.y + s.ny * lateral, tx: s.tx, ty: s.ty };
}
