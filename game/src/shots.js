// The screenshot scenes behind ?shot=start|play|end. Each one plays the
// real race forward from a fresh grid for a fixed amount of time, steered
// by the same AI that drives the rivals, so the frame is what a real race
// looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { aiDrive } from './car.js';
import { SCREEN_DONE, SCREEN_RACE, SCREEN_TITLE } from './render.js';

const PLAY_UNTIL_LAP = 2;
const PLAY_CAP_SECONDS = 90;
const END_CAP_SECONDS = 300;

/** Skip the countdown: the staged race is already under way. */
function startRace(world) {
  world.state.phase = 'race';
  world.state.countdownLeft = 0;
  world.state.message = '';
}

function autopilotStep(world) {
  const player = world.state.player;
  const drive = aiDrive(player, world.state.track, 0);
  return world.step(STEP, drive);
}

/**
 * Stage the named scene and return the screen to draw over it, plus the
 * extras the renderer needs. Any other name stages the title screen.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    return { screen: SCREEN_TITLE, extras: { showHelp: false, bestMs: 0, muted: false } };
  }
  startRace(world);
  if (name === 'play') {
    for (let i = 0; i < PLAY_CAP_SECONDS / STEP; i += 1) {
      autopilotStep(world);
      if (world.state.player.lap >= PLAY_UNTIL_LAP) break;
    }
    return { screen: SCREEN_RACE, extras: { showHelp: false, bestMs: 0, muted: false } };
  }
  for (let i = 0; i < END_CAP_SECONDS / STEP; i += 1) {
    autopilotStep(world);
    if (world.state.player.finished) break;
  }
  return { screen: SCREEN_DONE, extras: { showHelp: false, bestMs: world.state.player.finishTime, muted: false } };
}
