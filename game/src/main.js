// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, race, paused and results.
//
// ?seed=N fixes the trees and the rivals. ?shot=start|play|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FINISH, EVENT_PLAYER_LAP } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { BUTTONS, createRenderer, SCREEN_DONE, SCREEN_PAUSED, SCREEN_RACE, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function inside(click, rect) {
  return click && click.x >= rect.x && click.x <= rect.x + rect.w && click.y >= rect.y && click.y <= rect.y + rect.h;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.extras);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let showHelp = false;
  let muted = false;
  let accumulator = 0;
  let last = performance.now();
  let lastCountSecond = -1;

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.unlock();
    world.reset();
    lastCountSecond = -1;
    screen = SCREEN_RACE;
    announce('Race started. Three laps around Sunset Ridge.');
  }

  function finishRace() {
    const player = world.state.player;
    screen = SCREEN_DONE;
    audio.engineOff();
    audio.finish();
    if (player.finishTime > 0 && (best === 0 || player.finishTime < best)) {
      best = player.finishTime;
      saveBest(best);
    }
    announce(`Race over. You finished in ${Math.round(player.finishTime / 1000)} seconds.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    const click = input.takeClick();
    if (actions & ACTION_MUTE) {
      muted = audio.toggleMute();
      return;
    }
    if (screen === SCREEN_TITLE) {
      if (click && inside(click, BUTTONS.help)) {
        showHelp = !showHelp;
        return;
      }
      if (click && inside(click, BUTTONS.start)) {
        startRace();
        return;
      }
      if (actions & ACTION_CONFIRM) startRace();
    } else if (screen === SCREEN_RACE) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        audio.engineOff();
        announce('Paused.');
      } else if (actions & ACTION_RESTART) {
        startRace();
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM) || click) {
        screen = SCREEN_RACE;
        announce('Racing.');
      } else if (actions & ACTION_RESTART) {
        startRace();
      }
    } else if (screen === SCREEN_DONE) {
      if ((click && inside(click, BUTTONS.again)) || (actions & (ACTION_CONFIRM | ACTION_RESTART))) {
        startRace();
      }
    }
  }

  function step() {
    const state = world.state;
    if (screen === SCREEN_RACE && state.phase === 'countdown') {
      const second = Math.ceil(state.countdownLeft / 1000);
      if (second !== lastCountSecond && second >= 1 && second <= 3) {
        lastCountSecond = second;
        audio.count(second === 1);
      }
    }
    const events = world.step(STEP, input.drive());
    if (events & EVENT_PLAYER_LAP) {
      if (state.player.finished) {
        // finishRace() below plays the fanfare; nothing to add here.
      } else {
        audio.lap();
        announce(`Lap ${state.player.lap} of 3.`);
      }
    }
    if (events & EVENT_FINISH && !state.player.finished) {
      announce('A rival finished the race.');
    }
    if (state.phase === 'race' && state.countdownLeft <= 0 && lastCountSecond !== 0) {
      lastCountSecond = 0;
      audio.go();
    }
    if (screen === SCREEN_RACE && state.phase === 'done') finishRace();
    if (screen === SCREEN_RACE) audio.engine(state.player.speed, input.drive().throttle);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_RACE) {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
        if (screen !== SCREEN_RACE) break;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, { showHelp, bestMs: best, muted });
  }

  // Leaving the tab pauses a running race rather than letting rivals drive off unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      audio.engineOff();
      announce('Paused.');
    }
  });

  announce('Sunset Ridge Grand Prix. Press Enter or click Start Race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
