// One racing car: position, heading and a velocity vector. The physics splits
// the velocity into forward and sideways parts every step: the forward part is
// what the engine and the brakes change, and the sideways part is bled away by
// grip — a low grip value is what makes a car slide and drift instead of
// turning flat. Steering only bites while the car is moving, and it bites
// harder at low speed, like a real rack.

import { CAR } from './config.js';

/** A fresh car on the grid: `slot` 0..3, back from the start line. */
export function createCar(def, track, slot) {
  const back = 26 + slot * 52;
  const side = slot % 2 === 0 ? -38 : 38;
  const at = track.start;
  const angle = track.startAngle;
  const x = at.x - Math.cos(angle) * back + -Math.sin(angle) * side;
  const y = at.y - Math.sin(angle) * back + Math.cos(angle) * side;
  return {
    name: def.name,
    colour: def.colour,
    shape: def.shape,
    top: def.top,
    skill: def.skill,
    x, y, angle,
    vx: 0, vy: 0,
    speed: 0,
    steer: 0,
    drifting: false,
    offTrack: false,
    boost: 50,
    boosting: false,
    sampleIndex: 0,
    lap: 1,
    progress: 0,
    nextCheckpoint: 0,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    finished: false,
    finishTime: null,
    spin: 0,
  };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/**
 * Advance one car a fixed step. `drive` is { throttle 0..1, brake 0..1,
 * steer -1..1, boost } from the driver (human or AI). Returns nothing; the
 * car's fields are updated in place.
 */
export function stepCar(car, drive, dt, onTrackNow) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const forwardBefore = car.vx * fx + car.vy * fy;

  // Steering: only while moving, and sharper at low speed.
  const speedFactor = clamp(Math.abs(forwardBefore) / 220, 0, 1);
  const steerAuthority = 1 - 0.55 * speedFactor;
  car.angle += drive.steer * CAR.steerRate * steerAuthority * clamp(forwardBefore / 120, -1, 1) * dt;
  car.steer = drive.steer;

  // The heading has turned but the velocity has not: split the SAME velocity
  // into the new frame, so turning at speed creates real sideways velocity.
  // That sideways part is what grip bleeds away — slowly, while sliding.
  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  const nrx = -nfy;
  const nry = nfx;
  let forward = car.vx * nfx + car.vy * nfy;
  let sideways = car.vx * nrx + car.vy * nry;

  // Engine, brakes and reverse.
  if (drive.throttle > 0) forward += CAR.accel * drive.throttle * dt;
  if (drive.brake > 0) {
    if (forward > 20) forward -= CAR.brake * drive.brake * dt;
    else forward -= CAR.reverseAccel * drive.brake * dt;
  }

  // Nitro: a burst that spends the meter, only while moving forward.
  car.boosting = false;
  if (drive.boost && car.boost > 0 && forward > 60) {
    forward += CAR.boostAccel * dt;
    car.boost = Math.max(0, car.boost - CAR.boostDrain * dt);
    car.boosting = true;
  } else {
    car.boost = Math.min(100, car.boost + CAR.boostRefill * dt);
  }

  // Top speed, lower off the tarmac; grass and sand drag hard.
  const top = (car.boosting ? CAR.boostMax : CAR.maxSpeed) * car.top;
  const limit = onTrackNow ? top : top * CAR.offTrackMax;
  forward = clamp(forward, -CAR.maxReverse, limit);
  if (!onTrackNow) forward *= Math.max(0, 1 - CAR.offTrackDrag * dt);

  // Grip bleeds the sideways velocity away. Hard steering at speed keeps
  // more of it, which is the drift: the car slides, the tyres smoke.
  const hardTurn = Math.abs(drive.steer) > 0.7 && Math.abs(forward) > 240;
  const grip = hardTurn ? CAR.driftGrip : CAR.grip;
  sideways *= Math.exp(-grip * dt);
  car.drifting = hardTurn && Math.abs(sideways) > 45;
  car.offTrack = !onTrackNow;

  // Rebuild the velocity from its two parts and move.
  car.vx = nfx * forward + nrx * sideways;
  car.vy = nfy * forward + nry * sideways;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.abs(forward);
  if (car.spin > 0) car.spin = Math.max(0, car.spin - dt);
}

/** Speed in km/h for the HUD: one world unit is a decimetre, so a car at 560
 *  units a second is doing just over 200 km/h. */
export function kmh(car) {
  return Math.round(car.speed * 0.36);
}

/** A nudge back onto the track after a spin or a bad off. */
export function resetToTrack(car, track) {
  const at = track.samples[car.sampleIndex];
  car.x = at.x;
  car.y = at.y;
  car.angle = Math.atan2(at.ty, at.tx);
  car.vx = 0;
  car.vy = 0;
  car.speed = 0;
  car.spin = 0.5;
}
