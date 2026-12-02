// Senja Circuit entry point: the fixed-step loop, the self-test, the staged
// screenshots, and the `window.__race` handle the play-test driver uses.
import { CAR, STEP, VIEW } from './config.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import {
  autopilotInput, createRace, placeOf, positions, startRace, stepRace, togglePause,
} from './race.js';
import { drawRace, createCamera, snapCamera } from './render.js';
import { setupShot } from './shots.js';
import { nearestSample } from './track.js';

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || 7;
const shotScene = params.get('shot');
const selftest = params.get('selftest') === '1';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const noteEl = document.getElementById('note');
const testEl = document.getElementById('selftest');

const race = createRace(seed);
const camera = createCamera();
const input = createInput(canvas);
input.attach();
const audio = createAudio();

// Handle the play-test driver (and any curious player) can poke at.
window.__race = {
  state: race,
  player: () => race.cars[0],
  positions: () => positions(race),
  place: (car) => placeOf(race, car || race.cars[0]),
  start: () => startRace(race),
};

if (shotScene) {
  // Staged shot: build the scene once, snap the camera onto the player,
  // draw one frozen frame, hide the bars.
  if (noteEl) noteEl.style.display = 'none';
  if (testEl) testEl.style.display = 'none';
  setupShot(race, shotScene);
  snapCamera(camera, race);
  drawRace(ctx, race, camera, STEP);
} else if (selftest) {
  const result = runSelfTest();
  if (testEl) testEl.textContent = result;
  document.title = `Senja Circuit — ${result.split(' (')[0]}`;
  drawRace(ctx, race, camera, STEP);
} else {
  requestAnimationFrame(frame);
}

// ---- the live game loop -------------------------------------------------

let last = performance.now();
let acc = 0;
let lastCount = -1;
let lastLap = 1;

function frame(now) {
  const dtMs = Math.min(100, now - last);
  last = now;
  acc += dtMs / 1000;
  while (acc >= STEP) {
    acc -= STEP;
    tick(STEP);
  }
  drawRace(ctx, race, camera, dtMs / 1000);
  input.endFrame();
  requestAnimationFrame(frame);
}

function tick(dt) {
  const player = race.cars[0];
  if (race.messageT > 0) race.messageT -= dt;

  // Countdown ticks: one beep per number, a higher one on GO.
  if (race.phase === 'countdown') {
    const n = Math.ceil(race.countdownT);
    if (n !== lastCount && n > 0) {
      audio.ensure();
      audio.countTick(false);
      lastCount = n;
    }
  }
  if (race.phase === 'racing' && lastCount !== 0) {
    audio.ensure();
    audio.countTick(true);
    lastCount = 0;
  }

  // Keys that act once per press.
  if (input.wasPressed('Enter') || (input.mouse.clicked && race.phase === 'title')) {
    audio.ensure();
    if (race.phase === 'title' || race.phase === 'finished') {
      startRace(race);
      lastLap = 1;
      lastCount = -1;
    }
  }
  if (input.wasPressed('KeyR') && race.phase !== 'title') {
    startRace(race);
    lastLap = 1;
    lastCount = -1;
  }
  if (input.wasPressed('KeyP')) togglePause(race);
  if (input.wasPressed('KeyM')) {
    audio.ensure();
    race.muted = audio.toggleMute();
  }

  stepRace(race, input.drive(), dt);

  // Lap chime and finish fanfare, once per event.
  if (race.phase === 'racing' && player.lap !== lastLap) {
    if (player.lap > lastLap) audio.lapChime();
    lastLap = player.lap;
  }
  if (race.phase === 'finished' && lastLap !== 99) {
    audio.finishFanfare();
    lastLap = 99;
  }

  audio.update(player.speed, CAR.maxSpeed, player.skid, race.phase === 'racing' && !race.paused);
  if (noteEl && race.phase === 'title') {
    noteEl.textContent = 'Senja Circuit — press Enter to race. Arrow keys / WASD to drive.';
  }
}

// ---- self-test: invariants, run in the browser, no network ---------------

function runSelfTest() {
  const failures = [];
  let total = 0;
  const check = (name, ok) => {
    total += 1;
    if (!ok) failures.push(name);
  };
  const IDLE = { throttle: false, brake: false, steer: 0 };

  // 1. The spline is a closed 720-sample loop of real length.
  const track = race.track;
  check('samples', track.count === 720);
  check('track-length', track.length > 4000 && track.length < 12000);

  // 2. A car sitting on the centre line reads ~zero sideways offset.
  const mid = track.points[300];
  const onLine = nearestSample(track, mid.x, mid.y);
  check('centre-offset', Math.abs(onLine.offset) < 1 && onLine.index === 300);

  const lapSim = createRace(7);
  lapSim.playerAuto = true;
  lapSim.phase = 'countdown';
  lapSim.countdownT = 0.01;
  stepRace(lapSim, IDLE, STEP);

  // 3. A full autopilot race: everyone finishes 3 laps, sane lap times, no NaN.
  let guard = 0;
  while (lapSim.phase !== 'finished' && guard < 60 * 300) {
    stepRace(lapSim, IDLE, STEP);
    guard += 1;
  }
  check('all-finish', lapSim.phase === 'finished');
  check('finish-order', lapSim.results && lapSim.results.length === 4);
  let clean = true;
  for (const car of lapSim.cars) {
    if (!Number.isFinite(car.x) || !Number.isFinite(car.y) || !Number.isFinite(car.speed)) clean = false;
    if (car.lapTimes.length !== 3) clean = false;
    for (const t of car.lapTimes) if (!(t > 5 && t < 60)) clean = false;
  }
  check('laps-clean', clean);

  // 4. Cutting across the start line without all four sectors earns no lap.
  const cut = createRace(7);
  cut.playerAuto = true;
  cut.phase = 'racing';
  const p = cut.cars[0];
  const before = cut.track.points[cut.track.count - 12];
  const after = cut.track.points[6];
  p.x = before.x;
  p.y = before.y;
  p.angle = before.angle;
  p.prevSample = cut.track.count - 12;
  p.sectors = new Set([0]);
  p.speed = 300;
  p.x = after.x;
  p.y = after.y;
  stepRace(cut, IDLE, STEP);
  check('no-cut-lap', p.lap === 1);
  // ...while a car that did visit every sector does get the lap.
  p.sectors = new Set([0, 1, 2, 3]);
  p.prevSample = cut.track.count - 12;
  p.x = after.x;
  p.y = after.y;
  p.speed = 300;
  stepRace(cut, IDLE, STEP);
  check('full-lap-counts', p.lap === 2);

  // 5. A shunt separates the cars without collapsing their speed.
  const shunt = createRace(7);
  shunt.playerAuto = true;
  shunt.phase = 'racing';
  const a = shunt.cars[0];
  const b = shunt.cars[1];
  b.x = a.x + 10;
  b.y = a.y;
  a.speed = 300;
  b.speed = 300;
  stepRace(shunt, IDLE, STEP);
  const apart = Math.hypot(b.x - a.x, b.y - a.y);
  check('shunt-separates', apart > 30);
  check('shunt-keeps-speed', a.speed > 100 && b.speed > 100);

  // 6. A boost pad lifts the car past its normal top speed. The player is
  // driven by hand here (full throttle, no steering) so the autopilot's
  // corner braking cannot mask the boost.
  const boost = createRace(7);
  boost.phase = 'racing';
  const bp = boost.cars[0];
  const pad = boost.track.points[150];
  bp.x = pad.x;
  bp.y = pad.y;
  bp.angle = pad.angle;
  bp.speed = 560;
  stepRace(boost, { throttle: true, brake: false, steer: 0 }, STEP);
  check('boost-works', bp.boostT > 0 && bp.speed > 560);

  // 7. The same seed simulates the same race twice, bit for bit.
  const runA = createRace(7);
  const runB = createRace(7);
  for (const r of [runA, runB]) {
    r.playerAuto = true;
    r.phase = 'countdown';
    r.countdownT = 0.01;
    stepRace(r, IDLE, STEP);
    for (let i = 0; i < 60 * 30; i += 1) stepRace(r, IDLE, STEP);
  }
  check('deterministic', runA.cars[0].progress === runB.cars[0].progress
    && runA.cars[2].progress === runB.cars[2].progress);

  // 8. The autopilot input is well-formed for every driver.
  let sane = true;
  for (const car of lapSim.cars) {
    const inp = autopilotInput(lapSim, car, STEP);
    if (typeof inp.throttle !== 'boolean' || typeof inp.brake !== 'boolean'
      || !Number.isFinite(inp.steer) || Math.abs(inp.steer) > 1) sane = false;
  }
  check('autopilot-sane', sane);

  const passed = total - failures.length;
  return failures.length === 0
    ? `SELFTEST OK (${passed}/${total} checks)`
    : `SELFTEST FAIL (${passed}/${total}): ${failures.join(', ')}`;
}
