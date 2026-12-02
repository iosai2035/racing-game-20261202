// Everything that sits on top of the road: the lap counter, the speed, the
// position, the lap times, the boost meter, the minimap, and the title,
// countdown, pause and finish screens. The interface stays at the edges, so
// the track is never covered where the cars are.

import { FONT, LAPS_TO_WIN, PALETTE, VIEW } from './config.js';
import { kmh } from './car.js';
import { positionOf, positions } from './race.js';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
}

function text(ctx, value, x, y, size, colour, align = 'left', weight = '700') {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(value, x, y);
}

export function formatLapTime(ms) {
  if (ms === null || ms === undefined) return '--:--.---';
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  const millis = ms % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

function drawMinimap(ctx, race) {
  const w = 220;
  const h = 150;
  const x = VIEW.width - w - 16;
  const y = 16;
  panel(ctx, x, y, w, h);
  const sx = w / 2600;
  const sy = h / 1800;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 5;
  ctx.beginPath();
  const samples = race.track.samples;
  ctx.moveTo(samples[0].x * sx, samples[0].y * sy);
  for (const s of samples) ctx.lineTo(s.x * sx, s.y * sy);
  ctx.closePath();
  ctx.stroke();
  // Start line tick.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(samples[0].x * sx - 3, samples[0].y * sy - 3, 6, 6);
  for (const car of race.cars) {
    ctx.fillStyle = car.colour;
    ctx.beginPath();
    ctx.arc(car.x * sx, car.y * sy, car === race.player ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    if (car === race.player) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawHud(ctx, race) {
  const player = race.player;
  const pos = positionOf(race, player);
  // Lap counter, top left, big enough to read at a glance.
  panel(ctx, 16, 16, 210, 86);
  text(ctx, `LAP ${Math.min(player.lap, LAPS_TO_WIN)}/${LAPS_TO_WIN}`, 30, 52, 34, PALETTE.hudText);
  text(ctx, `${ordinal(pos)}  ·  ${race.cars.length} cars`, 30, 82, 17, PALETTE.hudMuted);
  // Speed, bottom right: a big number, its unit, and the boost meter under it.
  panel(ctx, VIEW.width - 216, VIEW.height - 132, 200, 116);
  text(ctx, `${kmh(player)}`, VIEW.width - 30, VIEW.height - 78, 52, PALETTE.hudText, 'right');
  text(ctx, 'km/h', VIEW.width - 30, VIEW.height - 54, 15, PALETTE.hudMuted, 'right');
  const meterX = VIEW.width - 200;
  const meterY = VIEW.height - 32;
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.roundRect(meterX, meterY, 168, 12, 6);
  ctx.fill();
  ctx.fillStyle = player.boosting ? '#37e0c8' : PALETTE.hudAccent;
  ctx.beginPath();
  ctx.roundRect(meterX, meterY, 168 * (player.boost / 100), 12, 6);
  ctx.fill();
  text(ctx, 'NITRO  [SPACE]', meterX, meterY - 8, 12, PALETTE.hudMuted);
  // Lap times, bottom left.
  panel(ctx, 16, VIEW.height - 118, 250, 102);
  text(ctx, 'LAP TIMES', 30, VIEW.height - 88, 13, PALETTE.hudMuted);
  const times = player.lapTimes;
  text(ctx, `LAST  ${formatLapTime(times[times.length - 1])}`, 30, VIEW.height - 60, 16, PALETTE.hudText);
  text(ctx, `BEST  ${formatLapTime(player.bestLap)}`, 30, VIEW.height - 34, 16, PALETTE.hudAccent);
  // Live positions, right edge under the minimap.
  const list = positions(race);
  panel(ctx, VIEW.width - 236, 182, 220, 30 + list.length * 24);
  text(ctx, 'POSITIONS', VIEW.width - 222, 206, 13, PALETTE.hudMuted);
  list.forEach((car, i) => {
    const y = 230 + i * 24;
    ctx.fillStyle = car.colour;
    ctx.beginPath();
    ctx.arc(VIEW.width - 222, y - 5, 6, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, `${i + 1}. ${car.name}`, VIEW.width - 208, y, 15, car === player ? PALETTE.hudText : PALETTE.hudMuted);
    text(ctx, car.finished ? 'DONE' : `LAP ${Math.min(car.lap, LAPS_TO_WIN)}`, VIEW.width - 30, y, 14, PALETTE.hudMuted, 'right');
  });
  // Off-track warning.
  if (player.offTrack && !player.finished) {
    text(ctx, 'OFF TRACK — SLOW DOWN', VIEW.width / 2, 120, 22, '#ffb020', 'center');
  }
  if (player.drifting) {
    text(ctx, 'DRIFT!', VIEW.width / 2, VIEW.height - 150, 26, '#37e0c8', 'center');
  }
}

function drawTitle(ctx, race, bestLap) {
  ctx.fillStyle = 'rgba(8, 14, 24, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  text(ctx, 'SUNSET COAST', VIEW.width / 2, 168, 64, '#ffd166', 'center');
  text(ctx, 'GRAND PRIX', VIEW.width / 2, 232, 64, PALETTE.hudText, 'center');
  text(ctx, 'A 3-lap sprint around the crescent bay — beat Mara, Juno and Theo.', VIEW.width / 2, 276, 20, PALETTE.hudMuted, 'center');
  text(ctx, '3 LAPS  ·  4 CARS  ·  NITRO PADS  ·  DRIFT THE HAIRPIN', VIEW.width / 2, 308, 16, PALETTE.hudAccent, 'center');
  panel(ctx, VIEW.width / 2 - 260, 350, 520, 150);
  text(ctx, 'DRIVE', VIEW.width / 2 - 240, 384, 15, PALETTE.hudMuted);
  text(ctx, '↑ / W  accelerate      ↓ / S  brake & reverse', VIEW.width / 2 - 240, 412, 17, PALETTE.hudText);
  text(ctx, '← → / A D  steer      SPACE  nitro boost', VIEW.width / 2 - 240, 440, 17, PALETTE.hudText);
  text(ctx, 'Mouse: point to steer, hold click to drive', VIEW.width / 2 - 240, 468, 17, PALETTE.hudText);
  if (bestLap) text(ctx, `Your best lap: ${formatLapTime(bestLap)}`, VIEW.width / 2, 540, 18, PALETTE.hudAccent, 'center');
  text(ctx, 'Press ENTER or click to start', VIEW.width / 2, 600, 24, PALETTE.hudText, 'center');
  text(ctx, 'P pauses  ·  R puts you back on the track  ·  M mutes', VIEW.width / 2, 632, 15, PALETTE.hudMuted, 'center');
}

function drawCountdown(ctx, race) {
  const left = Math.ceil(race.countdown);
  const label = left > 0 ? String(left) : 'GO!';
  ctx.fillStyle = 'rgba(8, 14, 24, 0.35)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // The three start lights.
  for (let i = 0; i < 3; i += 1) {
    const on = race.countdown <= 3 - i;
    ctx.fillStyle = on ? '#ff3b30' : '#3a3f47';
    ctx.beginPath();
    ctx.arc(VIEW.width / 2 - 56 + i * 56, 250, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  text(ctx, label, VIEW.width / 2, 420, 110, label === 'GO!' ? '#37e0c8' : PALETTE.hudText, 'center');
  text(ctx, `LAP 1/${LAPS_TO_WIN} — get ready`, VIEW.width / 2, 470, 20, PALETTE.hudMuted, 'center');
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8, 14, 24, 0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  text(ctx, 'PAUSED', VIEW.width / 2, 340, 56, PALETTE.hudText, 'center');
  text(ctx, 'Press P or ENTER to keep racing', VIEW.width / 2, 390, 20, PALETTE.hudMuted, 'center');
}

function drawFinish(ctx, race, bestLap) {
  ctx.fillStyle = 'rgba(8, 14, 24, 0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const player = race.player;
  const pos = positionOf(race, player);
  text(ctx, pos === 1 ? 'YOU WIN!' : `FINISHED ${ordinal(pos).toUpperCase()}`, VIEW.width / 2, 130, 56, pos === 1 ? '#ffd166' : PALETTE.hudText, 'center');
  text(ctx, 'Sunset Coast Grand Prix — 3 laps', VIEW.width / 2, 172, 20, PALETTE.hudMuted, 'center');
  panel(ctx, VIEW.width / 2 - 300, 210, 600, 60 + race.results.length * 34);
  text(ctx, 'RESULTS', VIEW.width / 2 - 276, 246, 15, PALETTE.hudMuted);
  race.results.forEach((car, i) => {
    const y = 282 + i * 34;
    ctx.fillStyle = car.colour;
    ctx.beginPath();
    ctx.arc(VIEW.width / 2 - 276, y - 5, 7, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, `${i + 1}. ${car.name}`, VIEW.width / 2 - 260, y, 19, car === player ? PALETTE.hudText : PALETTE.hudMuted);
    const gap = car === race.results[0] ? formatLapTime(Math.round(car.finishTime * 1000)) : `+${((car.finishTime - race.results[0].finishTime)).toFixed(1)}s`;
    text(ctx, gap, VIEW.width / 2 + 276, y, 17, PALETTE.hudMuted, 'right');
  });
  const y = 300 + race.results.length * 34;
  text(ctx, `Best lap: ${formatLapTime(bestLap)}`, VIEW.width / 2, y, 20, PALETTE.hudAccent, 'center');
  text(ctx, 'Press ENTER to race again', VIEW.width / 2, y + 48, 22, PALETTE.hudText, 'center');
}

/**
 * Paint the interface for the current screen, over the world the renderer
 * already drew. The canvas is letterboxed to the logical 1280x720 view with
 * the same scale the renderer uses, so HUD panels land in the same place at
 * any window size.
 */
export function drawOverlay(ctx, race, screen, bestLap) {
  const scale = Math.min(ctx.canvas.width / VIEW.width, ctx.canvas.height / VIEW.height);
  const ox = (ctx.canvas.width - VIEW.width * scale) / 2;
  const oy = (ctx.canvas.height - VIEW.height * scale) / 2;
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, ox, oy);
  if (screen === 'title') drawTitle(ctx, race, bestLap);
  else if (screen === 'countdown') { drawHud(ctx, race); drawMinimap(ctx, race); drawCountdown(ctx, race); }
  else if (screen === 'paused') { drawHud(ctx, race); drawMinimap(ctx, race); drawPaused(ctx); }
  else if (screen === 'finish') drawFinish(ctx, race, bestLap);
  else { drawHud(ctx, race); drawMinimap(ctx, race); }
  ctx.restore();
}
