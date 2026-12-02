// The three AI rivals. Each one chases a point a little way ahead of itself on
// the racing line, brakes before a sharp bend, and drives at its own top
// speed with a small wobble, so the pack spreads out over a race instead of
// driving in a train. A rival that falls far behind gets a gentle catch-up
// (rubber-banding), and one far ahead eases off, so the field stays close.

import { CAR } from './config.js';

/** How far ahead of itself, in lap fractions, each rival aims. */
const LOOKAHEAD = 0.012;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function angleDifference(target, current) {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * The drive input for one rival this step: throttle, brake, steer and boost.
 * `raceTime` feeds the wobble so a rival's pace varies through the race.
 */
export function driveRival(car, track, raceTime, playerProgress) {
  const s = car.progress % 1;
  const aim = track.samples[Math.floor((((s + LOOKAHEAD) % 1) * track.samples.length)) % track.samples.length];
  const wantAngle = Math.atan2(aim.y - car.y, aim.x - car.x);
  const turn = angleDifference(wantAngle, car.angle);
  const steer = clamp(turn * 2.2, -1, 1);

  // Brake before a bend: look further ahead and check how much the track turns.
  const ahead = track.samples[Math.floor((((s + 0.045) % 1) * track.samples.length)) % track.samples.length];
  const bend = Math.abs(angleDifference(Math.atan2(ahead.ty, ahead.tx), Math.atan2(aim.ty, aim.tx)));
  const cornerSpeed = bend > 0.55 ? 170 : bend > 0.3 ? 270 : 430;

  // Pace: the rival's own top speed, a slow wobble, and rubber-banding that
  // keeps the field within about a third of a lap of the player.
  const wobble = 0.94 + 0.06 * Math.sin(raceTime * 0.35 + car.name.length * 2.1);
  const gap = playerProgress - car.progress;
  const band = clamp(gap * 0.9, -0.12, 0.14);
  const target = Math.min(CAR.maxSpeed * car.top * wobble * (1 + band), cornerSpeed * 1.15);

  const drive = { throttle: 0, brake: 0, steer, boost: false };
  if (car.speed < target) drive.throttle = 1;
  else if (car.speed > target + 60) drive.brake = 0.7;
  // A rival uses its nitro on the long straight after the hairpin.
  if (s > 0.55 && s < 0.62 && car.boost > 40) drive.boost = true;
  return drive;
}
