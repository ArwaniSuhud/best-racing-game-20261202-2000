// The circuit: a closed Catmull-Rom spline through TRACK_POINTS, sampled into a dense
// polyline. Everything about racing on it — distance from the centreline, lap progress,
// sectors, boost pads — is answered from those samples.
import { TRACK, TRACK_POINTS, WORLD } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(random) {
  const n = TRACK_POINTS.length;
  const per = Math.floor(TRACK.samples / n);
  const pts = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = TRACK_POINTS[(i - 1 + n) % n];
    const p1 = TRACK_POINTS[i];
    const p2 = TRACK_POINTS[(i + 1) % n];
    const p3 = TRACK_POINTS[(i + 2) % n];
    for (let k = 0; k < per; k += 1) pts.push(catmullRom(p0, p1, p2, p3, k / per));
  }
  const count = pts.length;
  // Cumulative length, so a sample index maps to a distance along the lap.
  const cum = [0];
  for (let i = 1; i <= count; i += 1) {
    const a = pts[i - 1];
    const b = pts[i % count];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = cum[count];
  const angle = pts.map((p, i) => {
    const q = pts[(i + 1) % count];
    return Math.atan2(q[1] - p[1], q[0] - p[0]);
  });
  // Boost pads: short stretches of the centreline, stored as sample ranges.
  const boosts = TRACK.boostPads.map((f) => {
    const start = Math.floor(f * count);
    const len = Math.max(4, Math.floor(TRACK.boostLength * count));
    return { start, end: (start + len) % count };
  });
  // Scenery that never sits on the asphalt: trees, tyre stacks and two grandstands.
  const trees = [];
  const stacks = [];
  for (let i = 0; i < 90; i += 1) {
    const x = 60 + random() * (WORLD.width - 120);
    const y = 60 + random() * (WORLD.height - 120);
    const near = nearest(pts, x, y, 0);
    if (near.dist < TRACK.halfWidth + 130) continue;
    trees.push({ x, y, r: 16 + random() * 14, shade: random() });
  }
  for (let i = 0; i < 26; i += 1) {
    const s = Math.floor(random() * count);
    const side = random() < 0.5 ? -1 : 1;
    const a = angle[s] + (Math.PI / 2) * side;
    const d = TRACK.halfWidth + 34 + random() * 30;
    stacks.push({ x: pts[s][0] + Math.cos(a) * d, y: pts[s][1] + Math.sin(a) * d, r: 13 + random() * 5 });
  }
  const stands = [0.06, 0.52].map((f) => {
    const s = Math.floor(f * count);
    const a = angle[s] + Math.PI / 2;
    const d = TRACK.halfWidth + 78;
    return { x: pts[s][0] + Math.cos(a) * d, y: pts[s][1] + Math.sin(a) * d, angle: angle[s] };
  });
  return { pts, count, cum, length, angle, boosts, trees, stacks, stands };
}

/** Nearest sample to (x, y); `hint` starts the scan near the last answer. */
export function nearest(track, x, y, hint) {
  const { pts, count } = track;
  let best = hint | 0;
  let bd = Infinity;
  // Scan a window around the hint first (cars move a little per step), then the rest.
  const scan = (from, to) => {
    for (let i = from; i < to; i += 1) {
      const p = pts[i];
      const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
  };
  const lo = Math.max(0, best - 40);
  const hi = Math.min(count, best + 40);
  scan(lo, hi);
  if (bd > 90 * 90) {
    scan(0, lo);
    scan(hi, count);
  }
  return { index: best, dist: Math.sqrt(bd) };
}

/** Signed distance from the centreline: negative is left of the driving direction. */
export function signedOffset(track, x, y, index) {
  const p = track.pts[index];
  const a = track.angle[index];
  const dx = x - p[0];
  const dy = y - p[1];
  return -Math.sin(a) * dx + Math.cos(a) * dy;
}

export function onBoost(track, index) {
  for (const b of track.boosts) {
    if (b.start <= b.end) {
      if (index >= b.start && index <= b.end) return true;
    } else if (index >= b.start || index <= b.end) return true;
  }
  return false;
}

export function sectorOf(index, count) {
  return Math.floor((index / count) * TRACK.sectors);
}
