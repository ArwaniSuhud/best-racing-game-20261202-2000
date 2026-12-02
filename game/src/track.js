// Senja Circuit track: a closed Catmull-Rom spline sampled into 720 points,
// plus every query the race and the renderer need about that ribbon.
import { HALF_WIDTH, TRACK_POINTS, TRACK_SAMPLES, BOOST_PADS } from './config.js';
import { intRange, mulberry32, range } from './random.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the closed loop. Each sample carries its position and the direction
// of travel there, so cars, the camera and the minimap all agree on the line.
export function buildTrack(points = TRACK_POINTS, samples = TRACK_SAMPLES) {
  const n = points.length;
  const per = samples / n;
  const pts = [];
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < per; j += 1) {
      const t = j / per;
      const [x, y] = catmullRom(points[(i - 1 + n) % n], points[i], points[(i + 1) % n], points[(i + 2) % n], t);
      pts.push({ x, y, angle: 0 });
    }
  }
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  let length = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return { points: pts, count: pts.length, length };
}

// Wrap an index into [0, count).
export function wrapIndex(index, count) {
  return ((index % count) + count) % count;
}

// The closest sample to a point, searching the whole loop. The loop is short
// (720 samples) so a full scan every query stays cheap at 60 fps.
export function nearestSample(track, x, y, hint = -1) {
  let best = hint >= 0 ? hint : 0;
  let bestDist = Infinity;
  const pts = track.points;
  for (let i = 0; i < pts.length; i += 1) {
    const dx = pts[i].x - x;
    const dy = pts[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  const s = pts[best];
  // Signed sideways distance: positive is left of the direction of travel.
  const dx = x - s.x;
  const dy = y - s.y;
  const offset = -dx * Math.sin(s.angle) + dy * Math.cos(s.angle);
  return { index: best, dist: Math.sqrt(bestDist), offset, angle: s.angle, x: s.x, y: s.y };
}

// Which of the four sectors a sample sits in (sectors stop shortcutting).
export function sectorOf(index, count = TRACK_SAMPLES, sectors = 4) {
  return Math.floor((wrapIndex(index, count) / count) * sectors);
}

// Is a point on a boost pad? Pads are short strips across the track.
export function boostAt(track, x, y) {
  for (const pad of BOOST_PADS) {
    const c = track.points[wrapIndex(pad.sample, track.count)];
    const along = (x - c.x) * Math.cos(c.angle) + (y - c.y) * Math.sin(c.angle);
    const across = -(x - c.x) * Math.sin(c.angle) + (y - c.y) * Math.cos(c.angle);
    if (Math.abs(along) < pad.length / 2 && Math.abs(across) < HALF_WIDTH - 6) return pad;
  }
  return null;
}

// Scenery placed once per seed: palms, tyre stacks and two grandstands, all
// kept clear of the asphalt by rejection sampling against the spline.
export function buildScenery(track, seed) {
  const rng = mulberry32(seed * 7919 + 13);
  const trees = [];
  const tyres = [];
  const stands = [];
  const clearOfTrack = (x, y, margin) => nearestSample(track, x, y).dist > HALF_WIDTH + margin;
  let guard = 0;
  while (trees.length < 46 && guard < 3000) {
    guard += 1;
    const x = range(rng, 80, 2320);
    const y = range(rng, 80, 1520);
    if (clearOfTrack(x, y, 42)) trees.push({ x, y, r: range(rng, 14, 26), hue: intRange(rng, 0, 2) });
  }
  guard = 0;
  while (tyres.length < 10 && guard < 1500) {
    guard += 1;
    const x = range(rng, 120, 2280);
    const y = range(rng, 120, 1480);
    if (clearOfTrack(x, y, 26)) tyres.push({ x, y, r: range(rng, 12, 18) });
  }
  // Grandstands hug the outside of the start straight and the top straight.
  const standSpots = [
    { sample: 40, side: 1, w: 260, h: 54 },
    { sample: 430, side: -1, w: 300, h: 54 },
  ];
  for (const spot of standSpots) {
    const c = track.points[wrapIndex(spot.sample, track.count)];
    const nx = -Math.sin(c.angle) * spot.side;
    const ny = Math.cos(c.angle) * spot.side;
    stands.push({
      x: c.x + nx * (HALF_WIDTH + 62),
      y: c.y + ny * (HALF_WIDTH + 62),
      angle: c.angle,
      w: spot.w,
      h: spot.h,
    });
  }
  return { trees, tyres, stands };
}
