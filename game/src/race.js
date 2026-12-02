// Senja Circuit race: state, car physics, lap and sector rules, rival AI,
// collisions and the live running order. No drawing here — render.js does that.
import {
  CAR, DRIVERS, GRID_OFFSETS, HALF_WIDTH, LAPS, SECTORS, STEP,
} from './config.js';
import { boostAt, buildScenery, buildTrack, nearestSample, sectorOf, wrapIndex } from './track.js';

const TAU = Math.PI * 2;

function angleDiff(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// A fresh race: four cars on the grid behind the start line, countdown armed.
export function createRace(seed = 7) {
  const track = buildTrack();
  const scenery = buildScenery(track, seed);
  const cars = DRIVERS.map((driver, i) => {
    const slot = GRID_OFFSETS[i];
    const idx = wrapIndex(-slot, track.count);
    const s = track.points[idx];
    // Stagger the two columns sideways so nobody starts overlapped.
    const side = i % 2 === 0 ? -34 : 34;
    const x = s.x - Math.sin(s.angle) * side;
    const y = s.y + Math.cos(s.angle) * side;
    return {
      driver,
      x,
      y,
      angle: s.angle,
      speed: 0,
      sample: idx,
      offset: side,
      lap: 1,
      sectors: new Set([sectorOf(idx)]),
      lapStart: 0,
      lapTimes: [],
      bestLap: null,
      finished: false,
      finishTime: null,
      progress: 0,
      offTrack: false,
      wrongWay: false,
      boostT: 0,
      skid: 0,
      steerVis: 0,
      lastDelta: 0,
      wrongAccum: 0,
      prevSample: idx,
      finishedRank: 0,
    };
  });
  return {
    seed,
    track,
    scenery,
    cars,
    phase: 'title',
    countdownT: 0,
    time: 0,
    paused: false,
    muted: false,
    message: '',
    messageT: 0,
    results: null,
    finishCount: 0,
    playerAuto: false,
  };
}

// Move a car one fixed step from a {throttle, brake, steer} input.
function driveCar(race, car, input, dt) {
  const prevSpeed = car.speed;
  if (input.throttle) car.speed += CAR.accel * dt;
  if (input.brake) {
    car.speed -= (car.speed > 30 ? CAR.brake : CAR.accel * 0.9) * dt;
  }
  // Rolling drag, and heavy drag on the grass.
  car.speed -= car.speed * (car.offTrack ? CAR.offTrackDrag : 0.12) * dt;
  if (!input.throttle && !input.brake) car.speed -= car.speed * 0.35 * dt;
  const top = car.boostT > 0 ? CAR.boostMax : CAR.maxSpeed * car.driver.skill;
  if (car.speed > top) car.speed = Math.max(top, car.speed - 900 * dt);
  if (car.speed < -CAR.reverseMax) car.speed = -CAR.reverseMax;
  if (Math.abs(car.speed) < 4 && !input.throttle && !input.brake) car.speed = 0;

  // Steering bites harder the faster you go, and flips in reverse.
  const grip = clamp(Math.abs(car.speed) / 220, 0, 1);
  const dir = car.speed >= 0 ? 1 : -1;
  car.angle += input.steer * CAR.turnRate * grip * dir * dt;
  car.steerVis = input.steer;

  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;

  // Skid when turning hard at speed, or sliding on the grass.
  const turnSkid = Math.abs(input.steer) * grip * Math.abs(car.speed) / CAR.maxSpeed;
  car.skid = clamp(turnSkid + (car.offTrack ? 0.25 : 0), 0, 1);
  if (car.boostT > 0) car.boostT -= dt;
  return prevSpeed;
}

// Keep a car honest: off-track slowdown, a soft wall that pushes it back,
// and the sector/lap rules that make cutting the course pointless.
function trackDiscipline(race, car, dt) {
  const near = nearestSample(race.track, car.x, car.y, car.sample);
  car.sample = near.index;
  car.offset = near.offset;
  car.offTrack = Math.abs(near.offset) > HALF_WIDTH;

  // Soft wall: beyond the grass verge, shove the car back toward the ribbon
  // and nudge its nose back toward the direction of travel. Triggered close
  // to the edge (halfWidth + 14) so a driverless car can never beach itself
  // parallel to the track, out of reach of the push. The push runs along the
  // track normal toward the centre line: for a car left of the line (offset
  // positive) that is (+sin, -cos) of the travel angle, and the mirror below.
  if (Math.abs(near.offset) > HALF_WIDTH + 14) {
    const push = 700 * dt;
    const sign = near.offset > 0 ? 1 : -1;
    car.x += Math.sin(near.angle) * sign * push;
    car.y -= Math.cos(near.angle) * sign * push;
    const target = near.angle + (car.speed < 0 ? Math.PI : 0);
    car.angle += angleDiff(target, car.angle) * 1.4 * dt;
  }

  // Sectors: a lap only counts after all four have been visited in order.
  const sector = sectorOf(near.index);
  car.sectors.add(sector);
  const prev = car.prevSample;
  let delta = near.index - prev;
  if (delta > race.track.count / 2) delta -= race.track.count;
  if (delta < -race.track.count / 2) delta += race.track.count;
  car.lastDelta = delta;
  car.prevSample = near.index;

  // Wrong way: sustained backwards travel along the spline.
  car.wrongAccum = clamp(car.wrongAccum + delta, -400, 400);
  car.wrongWay = car.wrongAccum < -120 && car.speed > 40;

  // Start-line crossing, forward only, with every sector visited: the car
  // wraps from the high end of the sample ring back to the low end, so the
  // wrap-adjusted delta is positive. The first crossing after the start
  // cannot count — the car has only visited its starting sector so far.
  if (delta > 0 && near.index < 60 && prev > race.track.count - 60) {
    if (car.sectors.size >= SECTORS) {
      const lapTime = race.time - car.lapStart;
      if (car.lap > 0 && lapTime > 5) {
        car.lapTimes.push(lapTime);
        if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      }
      car.lap += 1;
      car.lapStart = race.time;
      if (car.lap > LAPS && !car.finished) {
        car.finished = true;
        car.finishTime = race.time;
        car.finishedRank = ++race.finishCount;
      }
    }
    car.sectors = new Set([0]);
  }
  car.progress = (car.lap - 1) * race.track.count
    + (car.finished ? race.track.count : near.index);
}

// The shared autopilot: used by the three rivals, by the staged screenshots
// and by the self-test, so the game can drive itself end to end.
export function autopilotInput(race, car, dt) {
  const track = race.track;
  const look = track.points[wrapIndex(car.sample + 26, track.count)];
  const want = Math.atan2(look.y - car.y, look.x - car.x);
  const steer = clamp(angleDiff(want, car.angle) * 2.4, -1, 1);

  // Brake for the corner ahead: how sharply the spline turns 60 samples on.
  const a1 = track.points[wrapIndex(car.sample + 12, track.count)].angle;
  const a2 = track.points[wrapIndex(car.sample + 64, track.count)].angle;
  const bend = Math.abs(angleDiff(a2, a1));
  let target = CAR.maxSpeed * car.driver.skill * clamp(1 - bend * 0.85, 0.5, 1);

  // Rubber-banding keeps the pack close: leaders ease off, trailers push.
  const player = race.cars[0];
  if (car !== player) {
    const gap = car.progress - player.progress;
    if (gap > 500) target *= 0.9;
    else if (gap < -500) target *= 1.09;
  }
  return {
    throttle: car.speed < target,
    brake: car.speed > target + 45,
    steer,
  };
}

// Collisions: always separate the bodies; only trade speed along the impact
// line when the cars are genuinely closing fast, so the pack never brakes
// itself to a crawl by touching.
export function resolveCollisions(race) {
  const cars = race.cars;
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = CAR.radius * 2;
      if (dist >= min || dist === 0) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (min - dist) / 2;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;
      const relVx = (Math.cos(b.angle) * b.speed - Math.cos(a.angle) * a.speed) * nx
        + (Math.sin(b.angle) * b.speed - Math.sin(a.angle) * a.speed) * ny;
      // Only trade speed when the cars are genuinely closing fast; a gentle
      // touch just separates them, so the pack never brakes itself to a crawl.
      if (relVx < -120) {
        const swap = relVx * 0.5;
        const aAlong = Math.cos(a.angle) * nx + Math.sin(a.angle) * ny;
        const bAlong = Math.cos(b.angle) * nx + Math.sin(b.angle) * ny;
        a.speed += swap * aAlong;
        b.speed -= swap * bAlong;
      }
    }
  }
}

// Live running order: finished cars first by finish time, then by progress.
export function positions(race) {
  return [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

export function placeOf(race, car) {
  return positions(race).indexOf(car) + 1;
}

// One fixed step of the whole race. `playerInput` drives car 0; when
// race.playerAuto is set, the autopilot drives it instead (shots, self-test).
export function stepRace(race, playerInput, dt = STEP) {
  if (race.paused) return;
  if (race.phase === 'countdown') {
    race.countdownT -= dt;
    if (race.countdownT <= 0) {
      race.phase = 'racing';
      race.time = 0;
      for (const car of race.cars) car.lapStart = 0;
    }
    return;
  }
  if (race.phase !== 'racing') return;
  race.time += dt;

  for (const car of race.cars) {
    const input = car.driver.player && !race.playerAuto
      ? playerInput
      : autopilotInput(race, car, dt);
    driveCar(race, car, input, dt);
    if (boostAt(race.track, car.x, car.y)) {
      car.boostT = 0.55;
      if (car.speed > 0) car.speed = Math.min(car.speed + 620 * dt, CAR.boostMax);
    }
  }
  resolveCollisions(race);
  for (const car of race.cars) trackDiscipline(race, car, dt);

  const player = race.cars[0];
  if (player.wrongWay) flashMessage(race, 'WRONG WAY!', 0.9);
  else if (player.offTrack && player.speed > 60) flashMessage(race, 'OFF TRACK', 0.9);

  if (race.cars.every((c) => c.finished)) {
    race.phase = 'finished';
    race.results = positions(race).map((car, i) => ({
      place: i + 1,
      name: car.driver.name,
      number: car.driver.number,
      color: car.driver.color,
      total: car.finishTime,
      bestLap: car.bestLap,
    }));
  }
}

function flashMessage(race, text, seconds) {
  race.message = text;
  race.messageT = seconds;
}

// Start the countdown from the title screen.
export function startRace(race) {
  if (race.phase === 'title' || race.phase === 'finished') {
    const fresh = createRace(race.seed);
    fresh.phase = 'countdown';
    fresh.countdownT = 3.2;
    fresh.playerAuto = race.playerAuto;
    fresh.muted = race.muted;
    Object.assign(race, fresh);
  }
}

export function togglePause(race) {
  if (race.phase === 'racing' || race.phase === 'countdown') race.paused = !race.paused;
}
