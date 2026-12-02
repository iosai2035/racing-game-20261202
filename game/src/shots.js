// The screenshot scenes behind ?shot=start|play|drift|finish. Each one plays
// the real rules forward from a fresh race for a fixed number of steps, steered
// by a simple autopilot (aim at a point ahead on the racing line, brake before
// a sharp bend), so the frame is what a real race looks like and the same seed
// always gives the same frame. The drift scene steers hard through the
// hairpin on purpose, so the skid marks and smoke are real.

import { STEP } from './config.js';
import { PHASE_COUNTDOWN, PHASE_FINISH, PHASE_RACE, stepRace } from './race.js';
import { onTrack } from './track.js';

const SAMPLE = STEP;
const PLAY_SECONDS = 20;
const DRIFT_SECONDS = 22;
const FINISH_LIMIT_SECONDS = 420;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function angleDifference(target, current) {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** The autopilot's drive for the player car this step. */
function autopilot(race, style) {
  const car = race.player;
  const track = race.track;
  const s = track.samples[car.sampleIndex].s;
  const look = style === 'drift' ? 0.008 : 0.014;
  const aim = track.samples[Math.floor((((s + look) % 1) * track.samples.length)) % track.samples.length];
  const wantAngle = Math.atan2(aim.y - car.y, aim.x - car.x);
  const turn = angleDifference(wantAngle, car.angle);
  let steer = clamp(turn * 2.4, -1, 1);
  if (style === 'drift') steer = clamp(steer * 1.6 + 0.35, -1, 1);
  const ahead = track.samples[Math.floor((((s + 0.05) % 1) * track.samples.length)) % track.samples.length];
  const bend = Math.abs(angleDifference(Math.atan2(ahead.ty, ahead.tx), Math.atan2(aim.ty, aim.tx)));
  // The drift style carries more speed into the bend on purpose: a car that
  // brakes to a crawl never slides, and a slide is what this scene is for.
  const cornerSpeed = style === 'drift'
    ? bend > 0.55 ? 280 : bend > 0.3 ? 350 : 430
    : bend > 0.55 ? 190 : bend > 0.3 ? 280 : 430;
  const drive = { throttle: 0, brake: 0, steer, boost: false };
  if (car.speed < cornerSpeed) drive.throttle = 1;
  else if (car.speed > cornerSpeed + 50) drive.brake = 0.7;
  if (style === 'drift' && s > 0.3 && s < 0.45 && car.boost > 30) drive.boost = true;
  return drive;
}

/**
 * Advance the race through `seconds` of racing with the autopilot at the
 * wheel. The race is started here (the staged race begins on the grid, not on
 * the title screen), so the frames are real racing, not a parked grid.
 */
function playForward(race, seconds, style) {
  race.phase = PHASE_RACE;
  race.time = 0;
  for (const car of race.cars) car.lapStartMs = 0;
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    if (race.phase === PHASE_FINISH) break;
    stepRace(race, autopilot(race, style), SAMPLE);
  }
  return race.phase;
}

/**
 * Set `race` to the named scene (start, play, drift or finish; any other name
 * is start) and return the screen to draw over it.
 */
export function stageShot(name, race) {
  if (name === 'play') {
    playForward(race, PLAY_SECONDS, 'normal');
    return { screen: PHASE_RACE };
  }
  if (name === 'drift') {
    // Drive until the player reaches a medium bend, then throw the car
    // sideways through it, steering WITH the bend: hard steering at speed is
    // what lays the skid marks and the smoke. The bend must be a medium one,
    // not the hairpin, or the slide runs wide off the road. After the flick
    // the car grips again and holds the line, while the smoke and the rubber
    // it just laid stay on the road. If a slide still runs off the track, the
    // staging tries the next bend instead of keeping a crashed frame.
    playForward(race, DRIFT_SECONDS, 'normal');
    const track = race.track;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      let slid = false;
      for (let i = 0; i < 6 * 60 && race.phase !== PHASE_FINISH; i += 1) {
        const car = race.player;
        const s = track.samples[car.sampleIndex].s;
        const aim = track.samples[Math.floor((((s + 0.014) % 1) * track.samples.length)) % track.samples.length];
        const ahead = track.samples[Math.floor((((s + 0.05) % 1) * track.samples.length)) % track.samples.length];
        const bend = angleDifference(Math.atan2(ahead.ty, ahead.tx), Math.atan2(aim.ty, aim.tx));
        if (Math.abs(bend) > 0.3 && Math.abs(bend) < 0.6 && car.speed > 300) {
          const direction = bend >= 0 ? 1 : -1;
          for (let j = 0; j < 0.45 / SAMPLE; j += 1) {
            stepRace(race, { throttle: 0.7, brake: 0.1, steer: 0.8 * direction, boost: false }, SAMPLE);
          }
          for (let j = 0; j < 0.5 / SAMPLE; j += 1) {
            stepRace(race, autopilot(race, 'normal'), SAMPLE);
          }
          slid = true;
          break;
        }
        stepRace(race, autopilot(race, 'normal'), SAMPLE);
      }
      if (!slid || race.phase === PHASE_FINISH) break;
      if (onTrack(track, race.player.x, race.player.y, race.player.sampleIndex).on) break;
    }
    return { screen: PHASE_RACE };
  }
  if (name === 'finish') {
    playForward(race, FINISH_LIMIT_SECONDS, 'normal');
    return { screen: race.phase === PHASE_FINISH ? PHASE_FINISH : PHASE_RACE };
  }
  // Start: the cars on the grid under the countdown lights, engines ready.
  race.phase = PHASE_COUNTDOWN;
  race.countdown = 2.4;
  return { screen: PHASE_COUNTDOWN };
}
