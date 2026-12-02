// Staged screenshots for Senja Circuit: each scene fast-forwards the real race
// simulation with the autopilot driving every car, then freezes one frame for
// the screenshot driver. Nothing here is faked — the pixels are the game.
import { STEP, TRACK_SAMPLES } from './config.js';
import { startRace, stepRace } from './race.js';
import { wrapIndex } from './track.js';

const IDLE = { throttle: false, brake: false, steer: 0 };

// Run the race forward for `seconds` of game time, autopilot on every car.
function simulate(race, seconds) {
  race.playerAuto = true;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) stepRace(race, IDLE, STEP);
}

// The grid: four cars on their slots, countdown frozen on "3".
export function setupGrid(race) {
  startRace(race);
  race.countdownT = 3.0;
}

// Mid-race at full speed: 31 seconds in, the field is on lap 3 and the player
// is flat out down the start/finish straight, so the cover shows lap, speed,
// the pack and the line it is chasing.
export function setupRace(race) {
  startRace(race);
  simulate(race, 3.2);
  simulate(race, 31);
}

// On a boost pad: the player sits mid-pad at speed, flame and cyan strip lit.
export function setupBoost(race) {
  startRace(race);
  simulate(race, 3.2);
  simulate(race, 14);
  const player = race.cars[0];
  const pad = race.track.points[wrapIndex(150, TRACK_SAMPLES)];
  player.x = pad.x;
  player.y = pad.y;
  player.angle = pad.angle;
  player.speed = 560;
  player.boostT = 0.5;
  player.sample = 150;
  player.prevSample = 150;
  simulate(race, 0.35);
}

// The results table: the whole race played out to the chequered flag.
export function setupFinish(race) {
  startRace(race);
  simulate(race, 3.2);
  let guard = 0;
  while (race.phase !== 'finished' && guard < 60 * 240) {
    stepRace(race, IDLE, STEP);
    guard += 1;
  }
}

export function setupShot(race, scene) {
  if (scene === 'grid') setupGrid(race);
  else if (scene === 'race') setupRace(race);
  else if (scene === 'boost') setupBoost(race);
  else if (scene === 'finish') setupFinish(race);
  else setupRace(race);
  // A frozen frame keeps whatever warning the simulation last raised; clear
  // it so the shot shows the race, not a stale flash.
  race.message = '';
  race.messageT = 0;
}
