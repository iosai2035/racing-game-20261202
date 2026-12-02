// The race itself: countdown lights, laps, checkpoints, positions, timing and
// the finish. A lap only counts when the car crosses the start line after
// passing every checkpoint in order, so cutting a corner gains nothing. The
// race also owns the skid marks and the tyre smoke, which are world objects
// the renderer paints under the cars.

import { CHECKPOINT_S, LAPS_TO_WIN, STEP } from './config.js';
import { createCar, resetToTrack, stepCar } from './car.js';
import { nearestSampleIndex, onTrack } from './track.js';
import { driveRival } from './rivals.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_FINISH = 'finish';

const COUNTDOWN_SECONDS = 3;
const MAX_SKIDS = 900;
const MAX_SMOKE = 120;

/** A fresh race: the player plus three rivals on the grid. */
export function createRace(track, defs) {
  const cars = defs.map((def, i) => createCar(def, track, i));
  return {
    track,
    cars,
    player: cars[0],
    phase: PHASE_TITLE,
    countdown: COUNTDOWN_SECONDS,
    time: 0,
    skidMarks: [],
    smoke: [],
    results: [],
    raceOver: false,
  };
}

/**
 * One car's lap bookkeeping for a step. `prevS` is the arc fraction before
 * the step and `s` after it; both come from the caller, so the wrap at the
 * start line is seen exactly once. Returns true when a lap was completed.
 */
function updateLap(car, prevS, s, raceTimeMs) {
  const wanted = CHECKPOINT_S[car.nextCheckpoint];
  if (wanted !== undefined && prevS < wanted && s >= wanted) {
    car.nextCheckpoint += 1;
  }
  // The start line is where s wraps from ~1 back to ~0.
  if (prevS > 0.9 && s < 0.1) {
    if (car.nextCheckpoint >= CHECKPOINT_S.length) {
      const lapMs = raceTimeMs - car.lapStartMs;
      car.lapTimes.push(lapMs);
      if (car.bestLap === null || lapMs < car.bestLap) car.bestLap = lapMs;
      car.lap += 1;
      car.nextCheckpoint = 0;
      car.lapStartMs = raceTimeMs;
      return true;
    }
    car.nextCheckpoint = 0;
  }
  return false;
}

/** Advance the race one fixed step. `input` is the player's drive for the step. */
export function stepRace(race, input, dt) {
  if (race.phase === PHASE_COUNTDOWN) {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.phase = PHASE_RACE;
      race.time = 0;
      for (const car of race.cars) car.lapStartMs = 0;
    }
    return;
  }
  if (race.phase !== PHASE_RACE) return;
  race.time += dt;

  for (const car of race.cars) {
    if (car.finished) continue;
    const prevS = race.track.samples[car.sampleIndex].s;
    const drive = car === race.player ? input : driveRival(car, race.track, race.time, race.player.progress);
    const ground = onTrack(race.track, car.x, car.y, car.sampleIndex);
    stepCar(car, drive, dt, ground.on);
    car.sampleIndex = ground.index;
    const s = race.track.samples[car.sampleIndex].s;
    car.progress = (car.lap - 1) + s;

    // Nitro pads on the asphalt refill the meter and give a kick.
    for (const pad of race.track.boosts) {
      if (Math.hypot(car.x - pad.x, car.y - pad.y) < 60) {
        car.boost = Math.min(100, car.boost + 60 * dt);
      }
    }

    // Skid marks and smoke while drifting.
    if (car.drifting) {
      leaveSkid(race, car);
      puffSmoke(race, car);
    }

    // Laps: checkpoints in order, then the start line.
    if (updateLap(car, prevS, s, Math.round(race.time * 1000)) && car.lap > LAPS_TO_WIN) {
      car.finished = true;
      car.finishTime = race.time;
      race.results.push(car);
      if (car === race.player) race.raceOver = true;
    }
  }

  // The race ends when the player finishes and the field is home, or when
  // every car has finished.
  if (race.results.length === race.cars.length) {
    finishRace(race);
  } else if (race.player.finished && race.time - race.player.finishTime > 12) {
    for (const car of race.cars) {
      if (!car.finished) {
        car.finished = true;
        car.finishTime = race.time + 30;
        race.results.push(car);
      }
    }
    finishRace(race);
  }

  // Age the skid marks and the smoke out.
  for (let i = race.skidMarks.length - 1; i >= 0; i -= 1) {
    race.skidMarks[i].life -= dt;
    if (race.skidMarks[i].life <= 0) race.skidMarks.splice(i, 1);
  }
  for (let i = race.smoke.length - 1; i >= 0; i -= 1) {
    const puff = race.smoke[i];
    puff.life -= dt;
    puff.x += puff.vx * dt;
    puff.y += puff.vy * dt;
    puff.size += 26 * dt;
    if (puff.life <= 0) race.smoke.splice(i, 1);
  }
}

function finishRace(race) {
  race.results.sort((a, b) => a.finishTime - b.finishTime);
  race.phase = PHASE_FINISH;
}

function leaveSkid(race, car) {
  const back = 16;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  for (const side of [-1, 1]) {
    const x = car.x - fx * back - fy * side * 9;
    const y = car.y - fy * back + fx * side * 9;
    race.skidMarks.push({ x, y, angle: car.angle, life: 14 });
  }
  if (race.skidMarks.length > MAX_SKIDS) race.skidMarks.splice(0, race.skidMarks.length - MAX_SKIDS);
}

function puffSmoke(race, car) {
  if (race.smoke.length >= MAX_SMOKE) return;
  const back = 20;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  race.smoke.push({
    x: car.x - fx * back + (Math.random() - 0.5) * 10,
    y: car.y - fy * back + (Math.random() - 0.5) * 10,
    vx: -car.vx * 0.15 + (Math.random() - 0.5) * 30,
    vy: -car.vy * 0.15 + (Math.random() - 0.5) * 30,
    size: 10 + Math.random() * 8,
    life: 0.7 + Math.random() * 0.4,
  });
}

/** Live positions, best first: finished cars by finish time, then by progress. */
export function positions(race) {
  return [...race.cars].sort((a, b) => {
    const ka = a.finished ? 1000 - (a.finishTime ?? 0) : a.progress;
    const kb = b.finished ? 1000 - (b.finishTime ?? 0) : b.progress;
    return kb - ka;
  });
}

/** 1-based position of `car` in the field. */
export function positionOf(race, car) {
  return positions(race).indexOf(car) + 1;
}

/** Reset the race to the title screen, keeping the best lap on record. */
export function resetRace(race, defs) {
  const fresh = createRace(race.track, defs);
  fresh.player.bestLap = race.player.bestLap;
  return fresh;
}

/** Put a car that has spun off back on the racing line. */
export function rescueCar(race, car) {
  resetToTrack(car, race.track);
  car.sampleIndex = nearestSampleIndex(race.track, car.x, car.y, car.sampleIndex);
}
