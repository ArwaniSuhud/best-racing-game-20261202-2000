// The race itself: cars, physics, laps, rivals and the race clock. No drawing and no
// browser in here, so the self-test and the staged screenshots can drive it headless.
import { CAR, DRIVERS, STEP, TRACK } from './config.js';
import { buildTrack, nearest, onBoost, sectorOf, signedOffset } from './track.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_FINISHED = 'finished';

export const EVENT_CHECKPOINT = 1;
export const EVENT_LAP = 2;
export const EVENT_FINISH = 4;
export const EVENT_BOOST = 8;
export const EVENT_BUMP = 16;

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function makeCar(driver, track, slot) {
  // Grid slots: two rows behind the start line, staggered left/right.
  const back = 26 + Math.floor(slot / 2) * 58;
  const side = slot % 2 === 0 ? -34 : 34;
  const s = (track.count - Math.round(back / (track.length / track.count))) % track.count;
  const p = track.pts[s];
  const a = track.angle[s];
  return {
    driver,
    x: p[0] - Math.cos(a) * back + -Math.sin(a) * side,
    y: p[1] - Math.sin(a) * back + Math.cos(a) * side,
    angle: a,
    speed: 0,
    sample: s,
    dist: 0,
    lap: 1,
    sectors: 0,
    rawCum: track.cum[s],
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    total: 0,
    finished: false,
    finishTime: null,
    offTrack: false,
    boosting: false,
    boostTime: 0,
    wrongWay: false,
    progress: 0,
    skid: 0,
    gridSlot: slot,
    // Each driver holds their own line through the corners, so the pack spreads out.
    lane: [-36, 6, 38, -12][slot] ?? 0,
  };
}

export function createRace(random, seed) {
  const track = buildTrack(random);
  const cars = DRIVERS.map((d, i) => makeCar(d, track, i));
  const state = {
    track,
    cars,
    phase: PHASE_TITLE,
    countdown: 0,
    time: 0,
    seed: seed ?? 7,
    events: 0,
    message: '',
    messageTime: 0,
    particles: [],
    skids: [],
    playerFinished: false,
    results: null,
  };

  function player() {
    return cars[0];
  }

  function reset() {
    const fresh = DRIVERS.map((d, i) => makeCar(d, track, i));
    for (let i = 0; i < cars.length; i += 1) Object.assign(cars[i], fresh[i]);
    state.phase = PHASE_TITLE;
    state.countdown = 0;
    state.time = 0;
    state.events = 0;
    state.message = '';
    state.messageTime = 0;
    state.particles.length = 0;
    state.skids.length = 0;
    state.playerFinished = false;
    state.results = null;
  }

  function startCountdown() {
    state.phase = PHASE_COUNTDOWN;
    state.countdown = 3.2;
    state.time = 0;
  }

  function startRace() {
    state.phase = PHASE_RACE;
    state.time = 0;
    for (const c of cars) {
      c.lapStart = 0;
      c.lap = 1;
      c.sectors = 0;
      c.progress = 0;
    }
  }

  function finishRace() {
    state.phase = PHASE_FINISHED;
    const ranked = [...cars].sort((a, b) => (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity));
    state.results = ranked.map((c, i) => ({
      place: i + 1,
      name: c.driver.name,
      color: c.driver.color,
      total: c.finishTime,
      bestLap: c.bestLap,
    }));
  }

  function sectorPassed(car, sector) {
    const mask = 1 << sector;
    if (car.sectors & mask) return;
    car.sectors |= mask;
    state.events |= EVENT_CHECKPOINT;
  }

  function crossStart(car) {
    // A lap counts only after every sector was visited in order: no cutting corners.
    const all = (1 << TRACK.sectors) - 1;
    if ((car.sectors & all) !== all) return;
    car.sectors = 0;
    const lapTime = state.time - car.lapStart;
    car.lapTimes.push(lapTime);
    if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
    car.lapStart = state.time;
    car.lap += 1;
    state.events |= EVENT_LAP;
    if (car.lap > TRACK.laps) {
      car.finished = true;
      car.finishTime = state.time;
      state.events |= EVENT_FINISH;
      if (car.driver.human) {
        state.playerFinished = true;
        state.message = 'FINISH!';
        state.messageTime = 2.5;
      }
    } else if (car.driver.human) {
      state.message = `LAP ${car.lap}/${TRACK.laps}`;
      state.messageTime = 1.6;
    }
  }

  function stepCar(car, dt, input) {
    const near = nearest(state.track, car.x, car.y, car.sample);
    car.sample = near.index;
    const off = signedOffset(state.track, car.x, car.y, car.sample);
    car.offTrack = Math.abs(off) > TRACK.halfWidth;
    const onShoulder = Math.abs(off) > TRACK.halfWidth && Math.abs(off) <= TRACK.halfWidth + 30;

    // Lap progress: unwrapped distance along the lap, so positions stay honest.
    const raw = state.track.cum[car.sample];
    let delta = raw - car.rawCum;
    if (delta > state.track.length / 2) delta -= state.track.length;
    if (delta < -state.track.length / 2) delta += state.track.length;
    car.rawCum = raw;
    car.progress += delta;
    if (car.progress < -60) car.wrongWay = true;
    if (car.progress > 0) car.wrongWay = false;
    if (car.progress >= state.track.length) {
      car.progress -= state.track.length;
      crossStart(car);
    }
    const sector = sectorOf(car.sample, state.track.count);
    sectorPassed(car, sector);

    // Steering: less bite at very low speed, none in reverse beyond a crawl.
    const spd = Math.abs(car.speed);
    const steerAuthority = Math.min(1, spd / 120);
    const steer = (input.steer || 0) * CAR.steerRate * steerAuthority * (car.speed < 0 ? -1 : 1);
    car.angle += steer * dt * (spd > 420 ? 0.72 : 1);

    // Throttle, brake and reverse.
    if (input.throttle) car.speed += CAR.accel * dt;
    if (input.brake) {
      car.speed -= (car.speed > 10 ? CAR.brake : CAR.reverseAccel) * dt;
      if (car.speed < -CAR.reverseMax) car.speed = -CAR.reverseMax;
    }
    if (!input.throttle && !input.brake) car.speed -= car.speed * 0.25 * dt;
    // Drag grows with speed; grass and gravel drag far harder.
    car.speed -= car.speed * CAR.drag * dt * (car.offTrack ? CAR.offTrackDrag * 2.2 : 1);
    if (car.offTrack && !onShoulder) car.speed -= car.speed * 0.9 * dt;
    // Boost pads throw the car forward.
    car.boosting = onBoost(state.track, car.sample) && car.speed > 60;
    if (car.boosting) {
      car.speed += CAR.boostAccel * dt;
      if (car.boostTime <= 0) state.events |= EVENT_BOOST;
      car.boostTime = 0.4;
    }
    if (car.boostTime > 0) car.boostTime -= dt;
    const cap = car.boostTime > 0 ? CAR.boostMax : CAR.maxSpeed;
    if (car.speed > cap) car.speed = Math.max(cap, car.speed - 500 * dt);
    if (car.speed < -CAR.reverseMax) car.speed = -CAR.reverseMax;

    car.x += Math.cos(car.angle) * car.speed * dt;
    car.y += Math.sin(car.angle) * car.speed * dt;

    // Soft wall: beyond the shoulder the car is pushed back toward the asphalt and
    // eased back onto the racing line, so running wide costs time instead of
    // grinding along the grass forever.
    const after = nearest(state.track, car.x, car.y, car.sample);
    const offAfter = signedOffset(state.track, car.x, car.y, after.index);
    if (Math.abs(offAfter) > TRACK.halfWidth + 14) {
      const push = Math.sign(offAfter);
      const a = state.track.angle[after.index];
      car.x -= -Math.sin(a) * push * 700 * dt;
      car.y -= Math.cos(a) * push * 700 * dt;
      car.angle += wrapAngle(a - car.angle) * 1.4 * dt;
      car.speed *= 1 - 1.6 * dt;
    }
    // Skid marks when steering hard at speed.
    car.skid = Math.abs(steer) > 1.2 && spd > 300 ? 1 : 0;
    if (car.skid) {
      state.skids.push({ x: car.x, y: car.y, angle: car.angle, life: 1.4 });
      if (state.skids.length > 220) state.skids.shift();
    }
  }

  function aiInput(car, dt) {
    return autopilotInput(state, car);
  }

  function collide() {
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = 40;
        if (d === 0 || d >= min) continue;
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        // Only a hard closing impact trades speed; a light rub just separates the
        // cars, so a bunched pack does not grind to a crawl.
        const closing = (a.speed - b.speed) * (Math.cos(a.angle) * nx + Math.sin(a.angle) * ny);
        if (Math.abs(closing) > 120) {
          const avg = (a.speed + b.speed) / 2;
          a.speed = avg * 0.94;
          b.speed = avg * 0.94;
          state.events |= EVENT_BUMP;
        }
      }
    }
  }

  function positions() {
    // Rank by laps completed, then progress along the current lap.
    return [...cars]
      .sort((a, b) => (b.lap - a.lap) || (b.progress - a.progress))
      .map((c) => c);
  }

  function step(dt, humanInput) {
    state.events = 0;
    if (state.phase === PHASE_COUNTDOWN) {
      state.countdown -= dt;
      if (state.countdown <= 0) startRace();
      return state.events;
    }
    if (state.phase !== PHASE_RACE) return state.events;
    state.time += dt;
    for (const car of cars) {
      const input = car.driver.human ? humanInput : aiInput(car, dt);
      stepCar(car, dt, input);
    }
    collide();
    if (state.messageTime > 0) state.messageTime -= dt;
    for (const s of state.skids) s.life -= dt;
    while (state.skids.length && state.skids[0].life <= 0) state.skids.shift();
    for (const p of state.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    state.particles = state.particles.filter((p) => p.life > 0);
    if (cars.every((c) => c.finished)) finishRace();
    else if (player().finished && state.time - (player().finishTime ?? 0) > 14) finishRace();
    return state.events;
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const v = 120 + Math.random() * 260;
      state.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.7 + Math.random() * 0.8, color });
    }
  }

  reset();
  return { state, reset, startCountdown, startRace, step, positions, player, burst };
}

/**
 * One autopilot for every car: chase a point ahead on the centreline on the car's
 * own line, and lift for the corner ahead. The staged screenshots and the self-test
 * steer the player with this same function, so the shots show a real race.
 */
export function autopilotInput(raceState, car) {
  const track = raceState.track;
  const look = Math.floor(30 + Math.abs(car.speed) * 0.06);
  const target = (car.sample + look) % track.count;
  const p = track.pts[target];
  const a = track.angle[target];
  const lane = car.lane + Math.sin(raceState.time * 0.21 + car.gridSlot * 2.1) * 8;
  const tx = p[0] + -Math.sin(a) * lane;
  const ty = p[1] + Math.cos(a) * lane;
  const want = Math.atan2(ty - car.y, tx - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  // Slow for the corner ahead: the sharper the turn, the earlier the lift.
  const ahead = track.angle[(car.sample + 70) % track.count];
  let turn = ahead - track.angle[car.sample];
  while (turn > Math.PI) turn -= Math.PI * 2;
  while (turn < -Math.PI) turn += Math.PI * 2;
  const cornerSpeed = 560 - Math.min(1, Math.abs(turn) * 1.1) * 220;
  // Rubber-banding keeps the race close: a rival behind the leader gets a little
  // extra pace, one ahead of it loses a little. The player never gets it.
  let rubber = 1;
  if (!car.driver.human && raceState.cars) {
    const leader = Math.max(...raceState.cars.map((c) => c.progress));
    rubber = car.progress < leader - 100 ? 1.05 : car.progress >= leader ? 0.97 : 1;
  }
  const targetSpeed = Math.min(CAR.maxSpeed * car.driver.skill * rubber, cornerSpeed);
  return {
    steer: Math.max(-1, Math.min(1, diff * 2.4)),
    throttle: car.speed < targetSpeed,
    brake: car.speed > targetSpeed + 40,
  };
}
