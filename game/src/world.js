// The race itself: laps, gates, timing, positions and car-to-car bumps.
// No drawing and no browser here: step() advances one fixed step and
// returns what happened as bit flags, so the caller can beep, announce
// and switch screens without the world knowing about any of that.
import { AI_COUNT, CAR_COLORS, CAR_NUMBERS, COUNTDOWN_MS, RACE_LAPS, STEP } from './config.js';
import { aiDrive, createCar, placeOnGrid, stepCar } from './car.js';
import { createTrack, sampleDelta } from './track.js';
import { range } from './random.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_PLAYER_LAP = 4;

const SKID_MAX = 260;
const BUMP_DIST = 30;

export function createWorld(random) {
  const track = createTrack(random);
  const cars = [];
  for (let i = 0; i < AI_COUNT + 1; i += 1) {
    cars.push(createCar(CAR_COLORS[i], CAR_NUMBERS[i], i === 0 ? 1 : 0.93 + random() * 0.05));
  }
  // Each rival prefers its own line across the track, so they spread out.
  const laterals = [0, -26, 24, -10].map((v, i) => (i === 0 ? 0 : v + range(random, -8, 8)));
  const state = {
    track, cars, player: cars[0],
    phase: 'countdown',
    countdownLeft: COUNTDOWN_MS,
    raceTime: 0,
    skids: [],
    message: '',
    messageUntil: 0,
    positions: [1, 2, 3, 4],
    bumps: new Set(),
  };

  function reset() {
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      placeOnGrid(car, track, i, cars.length);
      car.lap = 1;
      car.finished = false;
      car.finishTime = 0;
      car.nextGate = 0;
      car.gatesPassed = 0;
      car.unwrapped = car.sampleIndex - track.count; // behind the line: negative lap distance
      car.lapStartUnwrapped = car.unwrapped;
      car.lapStart = 0;
      car.lastLapMs = 0;
      car.bestLapMs = 0;
      car.wrongWay = false;
    }
    state.phase = 'countdown';
    state.countdownLeft = COUNTDOWN_MS;
    state.raceTime = 0;
    state.skids = [];
    state.message = '';
    state.messageUntil = 0;
    updatePositions();
  }

  function rankScore(car) {
    // A finisher always outranks a car still racing, earliest finish first.
    if (car.finished) return 1e9 + (1e6 - car.finishTime);
    return car.totalProgress;
  }

  function updatePositions() {
    const order = [...cars].sort((a, b) => rankScore(b) - rankScore(a));
    for (let i = 0; i < order.length; i += 1) state.positions[cars.indexOf(order[i])] = i + 1;
  }

  function crossGate(car) {
    // Gates sit at 25/50/75% of the lap, in sample units from the lap start.
    while (car.nextGate < track.gates.length) {
      const gateAt = car.lapStartUnwrapped + track.gates[car.nextGate];
      if (car.unwrapped >= gateAt) {
        car.nextGate += 1;
        car.gatesPassed += 1;
      } else break;
    }
  }

  function bumpCars() {
    // Positional push-apart every step, but the speed exchange only on the
    // step a pair first touches: scaling both speeds each step while they
    // overlap grinds both cars to a crawl, which is how a bump used to end
    // a race.
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const key = `${i}:${j}`;
        if (d >= BUMP_DIST || d === 0) {
          state.bumps.delete(key);
          continue;
        }
        const push = (BUMP_DIST - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        if (!state.bumps.has(key)) {
          state.bumps.add(key);
          const avg = (a.speed + b.speed) / 2;
          a.speed = avg * 0.96;
          b.speed = avg * 0.96;
        }
      }
    }
  }

  function recordSkids(car, dt) {
    if (Math.abs(car.slip) > 0.16 && Math.abs(car.speed) > 150) {
      const back = 14;
      const hx = Math.cos(car.angle);
      const hy = Math.sin(car.angle);
      const px = -hy;
      const py = hx;
      state.skids.push({ x: car.x - hx * back + px * 8, y: car.y - hy * back + py * 8, age: 0 });
      state.skids.push({ x: car.x - hx * back - px * 8, y: car.y - hy * back - py * 8, age: 0 });
      if (state.skids.length > SKID_MAX) state.skids.splice(0, state.skids.length - SKID_MAX);
    }
    for (let i = state.skids.length - 1; i >= 0; i -= 1) {
      state.skids[i].age += dt;
      if (state.skids[i].age > 1.4) state.skids.splice(i, 1);
    }
  }

  /**
   * One fixed step. `drive` is the player's { throttle, steer, brake }.
   * During the countdown the cars sit on the grid; after GO the clock runs.
   */
  function step(dt, drive) {
    let events = 0;
    if (state.phase === 'countdown') {
      state.countdownLeft -= dt * 1000;
      if (state.countdownLeft <= 0) {
        state.phase = 'race';
        state.message = 'GO!';
        state.messageUntil = state.raceTime + 900;
      }
      return events;
    }
    if (state.phase === 'done') return events;
    state.raceTime += dt * 1000;

    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      const prevIndex = car.sampleIndex;
      const input = i === 0 ? drive : aiDrive(car, track, laterals[i]);
      if (!car.finished) stepCar(car, track, dt, input);
      else if (car.speed > 0) stepCar(car, track, dt, { throttle: 0.2, steer: 0, brake: false });
      const moved = sampleDelta(track, prevIndex, car.sampleIndex);
      car.unwrapped += moved;
      car.totalProgress += moved * track.spacing;
      if (i === 0) {
        // Wrong way only counts when the car keeps moving backwards along
        // the track: a single flickering sample near a boundary is not it.
        car.wrongStreak = moved < 0 && car.speed > 40 ? (car.wrongStreak || 0) + 1 : 0;
        car.wrongWay = car.wrongStreak >= 12;
      }
      crossGate(car);
      recordSkids(car, dt);

      // A lap counts only after every gate: crossing the line early, by
      // cutting the infield, just keeps the lap open.
      if (!car.finished && car.unwrapped >= car.lapStartUnwrapped + track.count && car.nextGate >= track.gates.length) {
        const lapMs = state.raceTime - car.lapStart;
        car.lastLapMs = lapMs;
        if (car.bestLapMs === 0 || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
        car.lap += 1;
        car.lapStartUnwrapped += track.count;
        car.lapStart = state.raceTime;
        car.nextGate = 0;
        car.gatesPassed = 0;
        if (car.lap > RACE_LAPS) {
          car.finished = true;
          car.finishTime = state.raceTime;
          events |= EVENT_FINISH;
          if (i === 0) events |= EVENT_PLAYER_LAP;
        } else {
          events |= EVENT_LAP;
          if (i === 0) {
            events |= EVENT_PLAYER_LAP;
            state.message = car.lap === RACE_LAPS ? 'FINAL LAP' : `LAP ${car.lap}`;
            state.messageUntil = state.raceTime + 1500;
          }
        }
      }
    }
    bumpCars();
    updatePositions();
    if (state.player.finished && state.phase === 'race') {
      state.phase = 'done';
      state.message = 'FINISH!';
      state.messageUntil = state.raceTime + 2500;
    }
    return events;
  }

  reset();
  return { state, reset, step };
}
