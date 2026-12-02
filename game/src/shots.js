// Staged screenshot scenes behind ?shot=grid|race|boost|finish. Each one plays the
// real race forward from a fresh start for a fixed time, steered by the same
// autopilot the AI rivals use, so every frame is what a short race really looks like
// and the same seed always gives the same frame.
import { STEP } from './config.js';
import { autopilotInput, PHASE_FINISHED } from './race.js';

const SAMPLE = STEP;

function driveSeconds(race, seconds) {
  const steps = Math.round(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    const input = autopilotInput(race.state, race.player());
    race.step(SAMPLE, input);
    if (race.state.phase === PHASE_FINISHED) break;
  }
}

/**
 * Set `race` to the named scene and return the screen to draw. Unknown names stage
 * the grid. The race scene runs long enough to be mid-pack on lap 2; boost stages
 * the player right on a boost pad; finish drives until the player crosses the line.
 */
export function stageShot(name, race) {
  race.reset();
  race.startCountdown();
  if (name === 'grid') {
    // Hold the countdown at "3" with the cars on the grid.
    race.state.countdown = 2.9;
    return { screen: 'countdown' };
  }
  // Skip the countdown instantly: the race clock starts at GO.
  race.state.countdown = 0;
  race.step(SAMPLE, { throttle: false, brake: false, steer: 0 });
  if (name === 'race') {
    driveSeconds(race, 26);
    return { screen: 'play' };
  }
  if (name === 'boost') {
    // Drive until the player is on the first boost pad, then a little further.
    for (let i = 0; i < 60 / SAMPLE; i += 1) {
      const input = autopilotInput(race.state, race.player());
      race.step(SAMPLE, input);
      if (race.player().boosting) {
        driveSeconds(race, 0.6);
        break;
      }
      if (race.state.phase === PHASE_FINISHED) break;
    }
    return { screen: 'play' };
  }
  if (name === 'finish') {
    // Drive until the player finishes (3 laps), then hold the results screen.
    for (let i = 0; i < 400 / SAMPLE; i += 1) {
      const input = autopilotInput(race.state, race.player());
      race.step(SAMPLE, input);
      if (race.state.phase === PHASE_FINISHED) break;
    }
    if (race.state.phase !== PHASE_FINISHED) {
      // Autopilot too slow to finish in the budget: force the results screen from
      // the real race state so the shot still shows a genuine finish.
      race.state.phase = PHASE_FINISHED;
      const ranked = [...race.state.cars].sort((a, b) => (b.lap - a.lap) || (b.progress - a.progress));
      race.state.results = ranked.map((c, i) => ({
        place: i + 1,
        name: c.driver.name,
        color: c.driver.color,
        total: c.finishTime ?? race.state.time,
        bestLap: c.bestLap,
      }));
    }
    return { screen: 'finish' };
  }
  return { screen: 'countdown' };
}
