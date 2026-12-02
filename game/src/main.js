// Boot and the one loop: input is read every frame, the race advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens: title,
// countdown, race, paused and finish.
//
// ?seed=N fixes the rival wobble and the scenery. ?shot=start|play|drift|finish
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.

import { BEST_KEY, BEST_POS_KEY, LAPS_TO_WIN, PLAYER, RIVALS, STEP } from './config.js';
import { createRandom } from './random.js';
import { buildTrack } from './track.js';
import { createRace, PHASE_COUNTDOWN, PHASE_FINISH, PHASE_RACE, PHASE_TITLE, positionOf, rescueCar, resetRace, stepRace } from './race.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESCUE, createInput } from './input.js';
import { beep, cheer, toggleMute, unlockAudio, updateEngine } from './audio.js';
import { createRenderer } from './render.js';
import { drawOverlay } from './hud.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');
const track = buildTrack(createRandom(seed));
let race = createRace(track, [PLAYER, ...RIVALS]);
const renderer = createRenderer(canvas);

function readBestLap() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || null;
  } catch {
    return null;
  }
}

function saveBestLap(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function saveBestFinish(position) {
  try {
    const previous = Number.parseInt(window.localStorage.getItem(BEST_POS_KEY) ?? '99', 10);
    if (position < previous) window.localStorage.setItem(BEST_POS_KEY, String(position));
  } catch {
    // Same as above: best finish is best-effort only.
  }
}

function runShot(name) {
  const scene = stageShot(name, race);
  let painted = 0;
  function paint() {
    renderer.drawWorld(race);
    // The staged race's own best lap, not the stored one: a fresh browser
    // profile has nothing saved, and the finish screen must show the lap.
    drawOverlay(ctx, race, scene.screen, race.player.bestLap ?? readBestLap());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = PHASE_TITLE;
  let bestLap = readBestLap();
  let accumulator = 0;
  let last = performance.now();

  // A test hook for the screenshot/play-test driver: the live race state, a
  // steering hint (which way the track bends ahead) and every resource the
  // page loaded, so a driver can check for network requests.
  window.__sunset = {
    state() {
      const p = race.player;
      const s = track.samples[p.sampleIndex].s;
      const aim = track.samples[Math.floor((((s + 0.014) % 1) * track.samples.length)) % track.samples.length];
      let diff = Math.atan2(aim.y - p.y, aim.x - p.x) - p.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      return {
        screen, phase: race.phase, lap: p.lap, progress: +p.progress.toFixed(3),
        speedKmh: Math.round(p.speed * 0.36), pos: positionOf(race, p),
        finished: p.finished, steerHint: Math.abs(diff) < 0.12 ? 0 : diff > 0 ? 1 : -1,
        lapTimes: p.lapTimes, results: race.results.map((c) => c.name),
      };
    },
    requests() {
      return performance.getEntriesByType('resource').map((e) => e.name);
    },
  };

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startCountdown() {
    race = resetRace(race, [PLAYER, ...RIVALS]);
    race.phase = PHASE_COUNTDOWN;
    race.countdown = 3;
    screen = PHASE_COUNTDOWN;
    announce('Get ready. Three laps of Sunset Coast.');
  }

  function endRace() {
    screen = PHASE_FINISH;
    const player = race.player;
    if (player.bestLap !== null && (bestLap === null || player.bestLap < bestLap)) {
      bestLap = player.bestLap;
      saveBestLap(bestLap);
    }
    saveBestFinish(positionOf(race, player));
    cheer();
    announce(`Finished ${positionOf(race, player)} of ${race.cars.length}. Best lap ${player.bestLap ? `${Math.round(player.bestLap / 100) / 10} seconds` : 'not set'}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_RESCUE && screen === PHASE_RACE) {
      rescueCar(race, race.player);
      announce('Back on the track.');
    }
    if (actions & ACTION_CONFIRM && (screen === PHASE_TITLE || screen === PHASE_FINISH)) {
      unlockAudio();
      startCountdown();
    } else if (actions & ACTION_PAUSE && screen === PHASE_RACE) {
      screen = 'paused';
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === 'paused') {
      screen = PHASE_RACE;
      announce('Racing.');
    }
  }

  function step() {
    if (screen === PHASE_TITLE) return;
    if (screen === PHASE_COUNTDOWN) {
      const before = Math.ceil(race.countdown);
      stepRace(race, { throttle: 0, brake: 0, steer: 0, boost: false }, STEP);
      const after = Math.ceil(race.countdown);
      if (after < before && after > 0) beep(440);
      if (race.phase === PHASE_RACE) {
        beep(880, 0.3);
        screen = PHASE_RACE;
        announce('Go! Three laps.');
      }
      return;
    }
    if (screen !== PHASE_RACE) return;
    const drive = input.drive(race.player, (sx, sy) => renderer.toWorld(sx, sy));
    stepRace(race, drive, STEP);
    updateEngine(race.player.speed * 0.36, race.player.drifting, true);
    if (race.phase === PHASE_FINISH) endRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    while (accumulator >= STEP && (screen === PHASE_COUNTDOWN || screen === PHASE_RACE)) {
      step();
      accumulator -= STEP;
    }
    if (screen !== PHASE_COUNTDOWN && screen !== PHASE_RACE) accumulator = 0;
    renderer.drawWorld(race);
    drawOverlay(ctx, race, screen, bestLap);
  }

  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyM') {
      const muted = toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
  });

  // Leaving the tab pauses a running race rather than letting rivals drive unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === PHASE_RACE) {
      screen = 'paused';
      announce('Paused.');
    }
  });

  announce('Sunset Coast Grand Prix. Press Enter or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
