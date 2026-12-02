// The world painter: sea, sand and grass, the circuit with its kerbs and
// start line, the palms and grandstands, skid marks, tyre smoke and the four
// cars, each drawn in its own silhouette. A camera follows the player and the
// renderer scales the 1280x720 logical view to whatever window it is given.

import { CAR, PALETTE, VIEW } from './config.js';

const WORLD = { width: 2600, height: 1800 };
const SEA_TOP = 1640;
const SAND_TOP = 1560;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const camera = { x: 0, y: 0, zoom: 1 };
  let width = VIEW.width;
  let height = VIEW.height;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, Math.floor(rect.width));
    height = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  /** Where a screen point is in the world, for the mouse steering. */
  function toWorld(sx, sy) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height) * camera.zoom;
    const ox = (canvas.width - VIEW.width * scale) / 2;
    const oy = (canvas.height - VIEW.height * scale) / 2;
    return {
      x: camera.x + (sx * dpr - ox) / scale - VIEW.width / 2,
      y: camera.y + (sy * dpr - oy) / scale - VIEW.height / 2,
    };
  }

  function follow(player) {
    camera.zoom = 0.92;
    // The camera never shows outside the world: its centre stays a half-view
    // inside each edge.
    const halfW = VIEW.width / 2 / camera.zoom;
    const halfH = VIEW.height / 2 / camera.zoom;
    const targetX = Math.max(halfW, Math.min(WORLD.width - halfW, player.x));
    const targetY = Math.max(halfH, Math.min(WORLD.height - halfH, player.y));
    if (!camera.snapped) {
      // The first frame snaps straight onto the player, so a screenshot (or
      // the first frame of play) never shows empty ground while the camera
      // catches up.
      camera.x = targetX;
      camera.y = targetY;
      camera.snapped = true;
    } else {
      camera.x += (targetX - camera.x) * 0.12;
      camera.y += (targetY - camera.y) * 0.12;
    }
  }

  function drawGround() {
    // Grass everywhere, then the beach and the sea along the south shore.
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    // A faint mowing pattern, barely darker than the grass itself.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
    for (let gx = 0; gx < WORLD.width; gx += 240) {
      for (let gy = 0; gy < SAND_TOP; gy += 240) {
        if ((gx / 240 + gy / 240) % 2 === 0) ctx.fillRect(gx, gy, 120, 120);
      }
    }
    ctx.fillStyle = PALETTE.sand;
    ctx.fillRect(0, SAND_TOP, WORLD.width, SEA_TOP - SAND_TOP);
    ctx.fillStyle = PALETTE.sea;
    ctx.fillRect(0, SEA_TOP, WORLD.width, WORLD.height - SEA_TOP);
    // Waves: three pale lines rolling in.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    for (const [y, phase] of [[1670, 0], [1700, 40], [1735, 90]]) {
      ctx.beginPath();
      for (let x = 0; x <= WORLD.width; x += 40) {
        const yy = y + Math.sin((x + phase) / 160) * 6;
        if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
  }

  function drawTrack(track) {
    const samples = track.samples;
    const n = samples.length;
    const half = track.width / 2;
    // Tarmac: one wide stroke along the loop.
    ctx.beginPath();
    ctx.moveTo(samples[0].x, samples[0].y);
    for (let i = 1; i <= n; i += 1) ctx.lineTo(samples[i % n].x, samples[i % n].y);
    ctx.closePath();
    ctx.strokeStyle = PALETTE.tarmac;
    ctx.lineWidth = track.width;
    ctx.lineJoin = 'round';
    ctx.stroke();
    // Centre dashes.
    ctx.beginPath();
    ctx.setLineDash([26, 34]);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 4;
    ctx.moveTo(samples[0].x, samples[0].y);
    for (let i = 1; i <= n; i += 1) ctx.lineTo(samples[i % n].x, samples[i % n].y);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    // Kerbs: red and white blocks hugging the edges at the bends.
    for (let i = 0; i < n; i += 3) {
      const s = samples[i];
      const ahead = samples[(i + 6) % n];
      const bend = Math.abs(Math.atan2(ahead.ty, ahead.tx) - Math.atan2(s.ty, s.tx));
      if (bend < 0.06) continue;
      for (const side of [-1, 1]) {
        ctx.fillStyle = (Math.floor(i / 3) % 2 === 0) ? PALETTE.kerbRed : PALETTE.kerbWhite;
        const x = s.x + s.nx * side * (half + 4);
        const y = s.y + s.ny * side * (half + 4);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.atan2(s.ty, s.tx));
        ctx.fillRect(-7, -7, 14, 14);
        ctx.restore();
      }
    }
    // Chequered start/finish line across the straight.
    const start = track.start;
    ctx.save();
    ctx.translate(start.x, start.y);
    ctx.rotate(Math.atan2(start.ty, start.tx));
    const rows = 2;
    const cols = 8;
    const cell = track.width / cols;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#ffffff';
        ctx.fillRect(-7 + r * 7, -track.width / 2 + c * cell, 7, cell);
      }
    }
    ctx.restore();
    // Nitro pads: glowing chevrons on the asphalt.
    for (const pad of track.boosts) {
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.rotate(pad.angle);
      ctx.fillStyle = PALETTE.boostPad;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(-34, -26); ctx.lineTo(-8, 0); ctx.lineTo(-34, 26); ctx.lineTo(-20, 0);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(2, -26); ctx.lineTo(28, 0); ctx.lineTo(2, 26); ctx.lineTo(16, 0);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  }

  function drawScenery(track) {
    const { palms, rocks, stands } = track.scenery;
    for (const rock of rocks) {
      ctx.fillStyle = PALETTE.cliff;
      ctx.beginPath();
      ctx.ellipse(rock.x, rock.y, 26 * rock.size, 18 * rock.size, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.ellipse(rock.x - 6, rock.y - 5, 12 * rock.size, 7 * rock.size, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const palm of palms) {
      ctx.save();
      ctx.translate(palm.x, palm.y);
      ctx.rotate(palm.lean);
      ctx.strokeStyle = '#7a5230';
      ctx.lineWidth = 5 * palm.size;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(6 * palm.size, -22 * palm.size, 12 * palm.size, -34 * palm.size);
      ctx.stroke();
      ctx.fillStyle = '#2f7d32';
      for (let frond = 0; frond < 6; frond += 1) {
        const a = (frond / 6) * Math.PI * 2;
        ctx.save();
        ctx.translate(12 * palm.size, -34 * palm.size);
        ctx.rotate(a);
        ctx.beginPath();
        ctx.ellipse(14 * palm.size, 0, 15 * palm.size, 4.5 * palm.size, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    for (const stand of stands) {
      ctx.save();
      ctx.translate(stand.x, stand.y);
      ctx.rotate(stand.angle);
      ctx.fillStyle = '#37474f';
      ctx.fillRect(-70, -26, 140, 52);
      ctx.fillStyle = '#eceff1';
      for (let row = 0; row < 3; row += 1) {
        ctx.fillRect(-64, -20 + row * 16, 128, 9);
      }
      // A speckled crowd.
      const crowd = ['#e5484d', '#f5a524', '#2f7de1', '#46a758', '#f4f6f8'];
      for (let i = 0; i < 42; i += 1) {
        ctx.fillStyle = crowd[i % crowd.length];
        ctx.fillRect(-62 + (i % 14) * 9.4, -19 + Math.floor(i / 14) * 16, 5, 5);
      }
      ctx.restore();
    }
  }

  function drawSkids(race) {
    ctx.fillStyle = PALETTE.skid;
    for (const mark of race.skidMarks) {
      ctx.save();
      ctx.translate(mark.x, mark.y);
      ctx.rotate(mark.angle);
      ctx.globalAlpha = Math.min(0.65, mark.life / 14 * 0.65);
      ctx.fillRect(-10, -3, 20, 6);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawSmoke(race) {
    for (const puff of race.smoke) {
      ctx.fillStyle = PALETTE.smoke;
      ctx.globalAlpha = Math.max(0, puff.life / 1.1) * 0.55;
      ctx.beginPath();
      ctx.arc(puff.x, puff.y, puff.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawCar(car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    const L = CAR.length;
    const W = CAR.width;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(2, 3, L / 2 + 3, W / 2 + 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = car.colour;
    if (car.shape === 'formula') {
      // Long nose, open wheels, rear wing: the single-seater silhouette.
      ctx.fillRect(-L / 2 + 2, -W / 2 + 3, L - 14, W - 6);
      ctx.beginPath();
      ctx.moveTo(L / 2 - 12, -W / 2 + 4);
      ctx.lineTo(L / 2 + 4, -3);
      ctx.lineTo(L / 2 + 4, 3);
      ctx.lineTo(L / 2 - 12, W / 2 - 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#15181d';
      for (const [wx, wy] of [[L / 2 - 8, -W / 2 - 3], [L / 2 - 8, W / 2 - 3], [-L / 2 + 6, -W / 2 - 3], [-L / 2 + 6, W / 2 - 3]]) {
        ctx.fillRect(wx - 4, wy - 3, 9, 7);
      }
      ctx.fillStyle = car.colour;
      ctx.fillRect(-L / 2 - 2, -W / 2 - 2, 5, W + 4);
      ctx.fillStyle = '#dfe6ee';
      ctx.fillRect(-4, -6, 12, 12);
    } else if (car.shape === 'hatch') {
      ctx.beginPath();
      ctx.roundRect(-L / 2 + 4, -W / 2 + 2, L - 10, W - 4, 9);
      ctx.fill();
      ctx.fillStyle = '#1c2733';
      ctx.beginPath();
      ctx.roundRect(-6, -W / 2 + 5, 16, W - 10, 4);
      ctx.fill();
      ctx.fillStyle = car.colour;
      ctx.fillRect(L / 2 - 8, -W / 2 + 2, 6, W - 4);
    } else if (car.shape === 'pickup') {
      ctx.fillRect(-L / 2 + 2, -W / 2 + 2, L - 6, W - 4);
      ctx.fillStyle = '#1c2733';
      ctx.fillRect(L / 2 - 16, -W / 2 + 5, 10, W - 10);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(-L / 2 + 6, -W / 2 + 5, L - 26, W - 10);
    } else {
      // Coupe: a smooth fastback with a glass canopy.
      ctx.beginPath();
      ctx.moveTo(-L / 2 + 4, -W / 2 + 2);
      ctx.lineTo(L / 2 - 10, -W / 2 + 2);
      ctx.quadraticCurveTo(L / 2 + 2, 0, L / 2 - 10, W / 2 - 2);
      ctx.lineTo(-L / 2 + 4, W / 2 - 2);
      ctx.quadraticCurveTo(-L / 2 - 2, 0, -L / 2 + 4, -W / 2 + 2);
      ctx.fill();
      ctx.fillStyle = '#1c2733';
      ctx.beginPath();
      ctx.ellipse(2, 0, 11, W / 2 - 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Headlights and a white number plate so cars read apart at a glance.
    ctx.fillStyle = '#fff8c9';
    ctx.fillRect(L / 2 - 3, -W / 2 + 4, 3, 4);
    ctx.fillRect(L / 2 - 3, W / 2 - 8, 3, 4);
    ctx.restore();
  }

  /** Paint one frame of the world (no HUD). */
  function drawWorld(race) {
    follow(race.player);
    const scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height) * camera.zoom;
    const ox = (canvas.width - VIEW.width * scale) / 2;
    const oy = (canvas.height - VIEW.height * scale) / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0c1420';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, ox - camera.x * scale + (VIEW.width / 2) * scale, oy - camera.y * scale + (VIEW.height / 2) * scale);
    drawGround();
    drawTrack(race.track);
    drawScenery(race.track);
    drawSkids(race);
    for (const car of race.cars) drawCar(car);
    drawSmoke(race);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  return { drawWorld, toWorld, resize, camera };
}
