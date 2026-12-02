// One racing car: arcade physics and the AI that drives the rivals (and
// the screenshot autopilot). The car is a point with a heading and a speed
// along it; steering turns the heading, the grass drags, and a little
// sideways slip makes the tail step out when you throw it into a corner.
import { CAR } from './config.js';
import { nearest, pointAhead } from './track.js';

export function createCar(color, number, topSpeedFactor) {
  return {
    x: 0, y: 0, angle: 0, speed: 0, slip: 0,
    color, number, topSpeedFactor,
    // Race bookkeeping, filled in by the world.
    lap: 1, progress: 0, totalProgress: 0, finished: false, finishTime: 0,
    nextGate: 0, gatesPassed: 0, sampleIndex: 0, offTrack: false,
    lapStart: 0, lastLapMs: 0, bestLapMs: 0, wrongWay: false,
  };
}

export function placeOnGrid(car, track, slot, totalSlots) {
  // Two columns behind the start line, player (slot 0) at the front.
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  const back = 26 + row * 46;
  const side = col === 0 ? -34 : 34;
  const s = track.samples[(track.count - Math.round(back / track.spacing)) % track.count];
  car.x = s.x + s.nx * side;
  car.y = s.y + s.ny * side;
  car.angle = Math.atan2(s.ty, s.tx);
  car.speed = 0;
  car.slip = 0;
  car.sampleIndex = track.count - Math.round(back / track.spacing);
  car.progress = -back;
  car.totalProgress = -back;
}

/**
 * One physics step. `drive` is { throttle: -1..1, steer: -1..1, brake }.
 * Returns nothing; the car's speed, heading and slip are updated in place.
 */
export function stepCar(car, track, dt, drive) {
  const maxSpeed = CAR.maxSpeed * car.topSpeedFactor;
  const near = nearest(track, car.x, car.y);
  car.sampleIndex = near.index;
  car.offTrack = near.dist > track.halfWidth;

  let accel = 0;
  if (drive.throttle > 0) accel = CAR.accel * drive.throttle;
  else if (drive.throttle < 0) accel = -CAR.reverseAccel * -drive.throttle;
  if (drive.brake) accel -= CAR.brake * Math.sign(car.speed || 1);

  car.speed += accel * dt;
  // Rolling drag, and much more of it on the grass.
  const drag = car.offTrack ? CAR.offTrackDrag : 0.22;
  car.speed -= car.speed * drag * dt;
  const cap = car.offTrack ? maxSpeed * CAR.offTrackCap : maxSpeed;
  if (car.speed > cap) car.speed = cap;
  if (car.speed < -CAR.maxReverse) car.speed = -CAR.maxReverse;
  if (Math.abs(car.speed) < 4 && accel === 0) car.speed = 0;

  const speedRatio = Math.min(1, Math.abs(car.speed) / maxSpeed);
  const steerAuthority = Math.min(1, Math.abs(car.speed) / 60);
  const turn = drive.steer * CAR.steerRate * (1 - CAR.steerFalloff * speedRatio) * steerAuthority;
  car.angle += turn * dt * Math.sign(car.speed || 1);

  // Slip: the tail steps out under hard steering at speed, then grips back.
  const targetSlip = drive.steer * speedRatio * 0.18;
  car.slip += (targetSlip - car.slip) * Math.min(1, CAR.grip * dt * 0.4);
  const heading = car.angle + car.slip * 0.4;

  car.x += Math.cos(heading) * car.speed * dt;
  car.y += Math.sin(heading) * car.speed * dt;
}

/** How sharply the track bends `ahead` samples past the car: 0 on a straight. */
function curvatureAhead(track, index, ahead) {
  const a = track.samples[index];
  const b = track.samples[(index + ahead) % track.count];
  let d = Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx);
  if (d > Math.PI) d -= Math.PI * 2;
  else if (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

/**
 * The AI's hands: aim at a point a little ahead of the car on the racing
 * line, lift off where the track bends, brake only for a real hairpin.
 * `lateral` is this car's preferred line across the track, in world units.
 */
export function aiDrive(car, track, lateral) {
  // Off the track, the priority is getting back on it: aim close, keep the
  // throttle down, and only lift for a real hairpin at real speed.
  const recovering = car.offTrack;
  const lookAhead = recovering ? 16 + Math.abs(car.speed) * 0.05 : 26 + Math.abs(car.speed) * 0.09;
  const target = pointAhead(track, car.sampleIndex, Math.round(lookAhead), recovering ? 0 : lateral);
  const want = Math.atan2(target.y - car.y, target.x - car.x);
  // The car's heading grows unbounded over a race, so the difference must
  // be wrapped with atan2: a single ±2π correction fails once the heading
  // has wound past a full turn, and the car then steers hard the wrong way.
  const diff = Math.atan2(Math.sin(want - car.angle), Math.cos(want - car.angle));
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  const bend = curvatureAhead(track, car.sampleIndex, 46);
  const cornerSpeed = 540 - Math.min(300, bend * 900);
  const throttle = recovering
    ? (car.speed < 260 || bend < 0.5 ? 1 : 0.4)
    : (car.speed < cornerSpeed ? 1 : 0.25);
  return { throttle, steer, brake: bend > 0.5 && car.speed > 300 && !recovering };
}
