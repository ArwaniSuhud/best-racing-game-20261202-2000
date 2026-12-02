// Senja Circuit — glue: the frame loop, screens, buttons, keys and the self-test.
// The race rules live in race.js, the drawing in render.js; this file only runs them.
import { STEP, TRACK, VIEW } from './config.js';
import { makeRandom, mulberry32 } from './random.js';
import { createRace, autopilotInput, PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACE, PHASE_TITLE, EVENT_BOOST, EVENT_CHECKPOINT, EVENT_FINISH, EVENT_LAP } from './race.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) ? seedParam : 7;
const shotName = params.get('shot');
const selftest = params.get('selftest') === '1';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const renderer = createRenderer(canvas);
const input = createInput();
const audio = createAudio();
const race = createRace(makeRandom(seed), seed);
// Debug handle for automated play-tests (read-only from the console).
window.__race = race;

let paused = false;
let lastBeep = -1;

function note(text) {
  const el = document.getElementById('note');
  if (el) el.textContent = text;
}

function startRace() {
  audio.resume();
  race.reset();
  race.startCountdown();
  lastBeep = -1;
  note('Balapan dimulai — gas!');
}

function togglePause() {
  if (race.state.phase !== PHASE_RACE) return;
  paused = !paused;
  note(paused ? 'Jeda — tekan P untuk lanjut' : '');
}

function hitButton(x, y) {
  for (const b of renderer.buttons) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
  }
  return null;
}

input.onClick = (x, y) => {
  const id = hitButton(x, y);
  if (id === 'start') startRace();
  else if (id === 'restart') startRace();
  else if (id === 'mute') {
    const muted = audio.toggleMute();
    note(muted ? 'Suara mati (M untuk hidupkan)' : 'Suara hidup');
  }
};

input.onKey = (key, down) => {
  if (!down) return;
  audio.resume();
  if (key === 'enter') {
    if (race.state.phase === PHASE_TITLE || race.state.phase === PHASE_FINISHED) startRace();
  } else if (key === 'r') {
    if (race.state.phase === PHASE_RACE || race.state.phase === PHASE_FINISHED) startRace();
  } else if (key === 'p') {
    togglePause();
  } else if (key === 'm') {
    const muted = audio.toggleMute();
    note(muted ? 'Suara mati (M untuk hidupkan)' : 'Suara hidup');
  }
};

input.attach(canvas);

function frame(now) {
  if (shotName) return; // Staged shots render one frozen frame, below.
  const dt = STEP;
  if (!paused && race.state.phase === PHASE_COUNTDOWN) {
    const n = Math.ceil(race.state.countdown);
    if (n !== lastBeep && n > 0) {
      audio.countdownBeep(false);
      lastBeep = n;
    }
  }
  if (!paused) {
    const events = race.step(dt, input.state);
    const p = race.player();
    if (events & EVENT_CHECKPOINT) audio.checkpoint();
    if (events & EVENT_LAP) audio.lap();
    if (events & EVENT_FINISH) {
      audio.finish();
      race.burst(p.x, p.y, '#ffd23e', 60);
      race.burst(p.x, p.y, '#ff7a1a', 40);
    }
    if (events & EVENT_BOOST) audio.checkpoint();
    audio.engineSound(p.speed, input.state.throttle, race.state.phase === PHASE_RACE);
    audio.skidSound(p.skid === 1 && race.state.phase === PHASE_RACE);
  }
  renderer.render(race);
  requestAnimationFrame(frame);
}

function runSelftest() {
  const fails = [];
  const ok = (name, cond) => {
    if (!cond) fails.push(name);
  };
  // Seeded RNG repeats itself.
  const a = mulberry32(7);
  const b = mulberry32(7);
  ok('rng-deterministic', a() === b() && a() === b());
  // The track is a real loop.
  const t = race.state.track;
  ok('track-length', t.length > 2000 && t.count === 720);
  ok('track-closed', Math.hypot(t.pts[0][0] - t.pts[t.count - 1][0], t.pts[0][1] - t.pts[t.count - 1][1]) < 400);
  // An autopilot race finishes 3 laps with sane numbers and no NaN anywhere.
  const test = createRace(makeRandom(7), 7);
  test.startCountdown();
  test.state.countdown = 0;
  test.step(STEP, { throttle: false, brake: false, steer: 0 });
  let finished = false;
  for (let i = 0; i < 400 / STEP; i += 1) {
    const events = test.step(STEP, autopilotInput(test.state, test.player()));
    void events;
    if (test.state.phase === PHASE_FINISHED) {
      finished = true;
      break;
    }
  }
  const p = test.player();
  ok('race-finishes', finished);
  ok('laps-counted', p.lap > TRACK.laps);
  ok('no-nan', test.state.cars.every((c) => Number.isFinite(c.x) && Number.isFinite(c.y) && Number.isFinite(c.speed)));
  ok('best-lap', p.bestLap !== null && p.bestLap > 5 && p.bestLap < 120);
  ok('positions', test.positions().length === 4);
  const result = fails.length === 0 ? 'SELFTEST OK' : `SELFTEST FAIL: ${fails.join(', ')}`;
  document.title = result;
  const el = document.getElementById('selftest');
  if (el) el.textContent = result;
  console.log(result);
  return result;
}

if (selftest) {
  for (const id of ['note', 'selftest']) {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  }
  runSelftest();
  renderer.snapCamera(race);
  renderer.render(race);
} else if (shotName) {
  for (const id of ['note', 'selftest']) {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  }
  const staged = stageShot(shotName, race);
  void staged;
  renderer.snapCamera(race);
  renderer.render(race);
  document.title = `shot:${shotName}`;
} else {
  renderer.snapCamera(race);
  renderer.render(race);
  requestAnimationFrame(frame);
}
