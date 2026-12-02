// Everything on screen: the track, the cars, the particles and the HUD. The camera
// follows the player with the world pointing north, so the circuit is recognisable in
// a single screenshot. Buttons are drawn here and their hit boxes are returned for
// the mouse handler in main.js.
import { CAR, TRACK, VIEW } from './config.js';
import { PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACE, PHASE_TITLE } from './race.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_FINISH = 'finish';

const GRASS_A = '#3f9e4d';
const GRASS_B = '#358740';
const ASPHALT = '#3a3f47';
const ASPHALT_EDGE = '#2c3038';
const KERB_RED = '#e23b3b';
const KERB_WHITE = '#f4f4f4';

function fmtTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  roundRect(ctx, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 7);
  ctx.fillStyle = car.driver.color;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  // Nose, cockpit, rear wing and racing number.
  ctx.fillStyle = car.driver.dark;
  roundRect(ctx, CAR.length / 2 - 12, -CAR.width / 2 + 2, 10, CAR.width - 4, 3);
  ctx.fill();
  roundRect(ctx, -CAR.length / 2 + 2, -CAR.width / 2 + 2, 8, CAR.width - 4, 3);
  ctx.fill();
  ctx.fillStyle = '#101418';
  roundRect(ctx, -6, -9, 16, 18, 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.driver.number), 2, 0.5);
  // Wheels.
  ctx.fillStyle = '#0c0e11';
  for (const [wx, wy] of [[-14, -13], [12, -13], [-14, 13], [12, 13]]) {
    roundRect(ctx, wx - 5, wy - 3, 10, 6, 2);
    ctx.fill();
  }
  if (car.boosting) {
    ctx.fillStyle = 'rgba(64,224,255,0.75)';
    ctx.beginPath();
    ctx.moveTo(-CAR.length / 2 - 4, -8);
    ctx.lineTo(-CAR.length / 2 - 22, 0);
    ctx.lineTo(-CAR.length / 2 - 4, 8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const buttons = [];
  let camX = 0;
  let camY = 0;
  let zoom = 0.92;

  function drawTrack(race) {
    const { track } = race.state;
    const { pts, count } = track;
    // Grass with a mown checkerboard, faint enough to stay quiet behind the race.
    ctx.fillStyle = GRASS_A;
    ctx.fillRect(camX - VIEW.width / 2 / zoom - 80, camY - VIEW.height / 2 / zoom - 80, VIEW.width / zoom + 160, VIEW.height / zoom + 160);
    ctx.fillStyle = GRASS_B;
    const cell = 260;
    const x0 = Math.floor((camX - VIEW.width / 2 / zoom) / cell) * cell;
    const y0 = Math.floor((camY - VIEW.height / 2 / zoom) / cell) * cell;
    for (let x = x0; x < camX + VIEW.width / 2 / zoom + cell; x += cell) {
      for (let y = y0; y < camY + VIEW.height / 2 / zoom + cell; y += cell) {
        if (((x / cell + y / cell) % 2 + 2) % 2 === 0) ctx.fillRect(x, y, cell, cell);
      }
    }
    // Grandstands.
    for (const s of track.stands) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.fillStyle = '#8a6d3b';
      roundRect(ctx, -150, -34, 300, 68, 8);
      ctx.fill();
      ctx.fillStyle = '#f2ead8';
      for (let r = 0; r < 3; r += 1) ctx.fillRect(-140, -26 + r * 20, 280, 10);
      ctx.fillStyle = '#20242a';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SENJA CIRCUIT', 0, 4);
      ctx.restore();
    }
    // Tyre stacks and trees.
    for (const s of track.stacks) {
      ctx.fillStyle = '#14171c';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8e8e8';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const t of track.trees) {
      ctx.fillStyle = t.shade < 0.5 ? '#1f6b2e' : '#2a7d38';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Asphalt ribbon, kerbs and centre dashes.
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < count; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
    };
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    path();
    ctx.strokeStyle = ASPHALT_EDGE;
    ctx.lineWidth = (TRACK.halfWidth + 8) * 2;
    ctx.stroke();
    path();
    ctx.strokeStyle = ASPHALT;
    ctx.lineWidth = TRACK.halfWidth * 2;
    ctx.stroke();
    // Kerb dashes along both edges.
    for (const side of [-1, 1]) {
      for (let i = 0; i < count; i += 18) {
        const p = pts[i];
        const a = track.angle[i];
        const nx = -Math.sin(a) * side;
        const ny = Math.cos(a) * side;
        ctx.fillStyle = (Math.floor(i / 18) % 2 === 0 ? KERB_RED : KERB_WHITE);
        ctx.save();
        ctx.translate(p[0] + nx * (TRACK.halfWidth + 2), p[1] + ny * (TRACK.halfWidth + 2));
        ctx.rotate(a);
        ctx.fillRect(-14, -7, 28, 14);
        ctx.restore();
      }
    }
    // Centre dashed line.
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([26, 34]);
    path();
    ctx.stroke();
    ctx.setLineDash([]);
    // Boost pads: cyan chevrons across the asphalt.
    for (const b of track.boosts) {
      for (let i = b.start; i !== (b.end + 1) % count; i = (i + 1) % count) {
        if (i % 2 !== 0) continue;
        const p = pts[i];
        const a = track.angle[i];
        ctx.save();
        ctx.translate(p[0], p[1]);
        ctx.rotate(a);
        ctx.fillStyle = 'rgba(64,224,255,0.85)';
        ctx.beginPath();
        ctx.moveTo(-6, -TRACK.halfWidth + 12);
        ctx.lineTo(10, 0);
        ctx.lineTo(-6, TRACK.halfWidth - 12);
        ctx.lineTo(2, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        if (i === b.end) break;
      }
    }
    // Start/finish: a checkered band across the track at sample 0.
    const p0 = pts[0];
    const a0 = track.angle[0];
    ctx.save();
    ctx.translate(p0[0], p0[1]);
    ctx.rotate(a0);
    const cellW = 16;
    const cellH = (TRACK.halfWidth * 2) / 6;
    for (let r = 0; r < 6; r += 1) {
      for (let c = 0; c < 2; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
        ctx.fillRect(c * cellW - cellW, -TRACK.halfWidth + r * cellH, cellW, cellH);
      }
    }
    ctx.restore();
  }

  function drawSkids(race) {
    ctx.strokeStyle = 'rgba(15,15,15,0.35)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const s of race.state.skids) {
      ctx.globalAlpha = Math.max(0, Math.min(1, s.life));
      ctx.beginPath();
      ctx.moveTo(s.x - Math.cos(s.angle) * 10, s.y - Math.sin(s.angle) * 10);
      ctx.lineTo(s.x + Math.cos(s.angle) * 10, s.y + Math.sin(s.angle) * 10);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawParticles(race) {
    for (const p of race.state.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
    }
    ctx.globalAlpha = 1;
  }

  function drawMinimap(race) {
    const { track } = race.state;
    const w = 190;
    const h = 124;
    const x = VIEW.width - w - 16;
    const y = VIEW.height - h - 16;
    ctx.save();
    ctx.fillStyle = 'rgba(10,14,18,0.72)';
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    const sx = (w - 16) / 2600;
    const sy = (h - 16) / 1700;
    ctx.strokeStyle = '#cfd6de';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    track.pts.forEach((p, i) => {
      const px = x + 8 + p[0] * sx;
      const py = y + 8 + p[1] * sy;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();
    for (const car of race.state.cars) {
      const px = x + 8 + car.x * sx;
      const py = y + 8 + car.y * sy;
      ctx.fillStyle = car.driver.color;
      ctx.beginPath();
      ctx.arc(px, py, car.driver.human ? 6 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHud(race) {
    const p = race.player();
    const order = race.positions();
    const place = order.indexOf(p) + 1;
    const kmh = Math.round(Math.abs(p.speed) * 0.45);
    ctx.save();
    // Top-left: lap and position.
    ctx.fillStyle = 'rgba(10,14,18,0.72)';
    roundRect(ctx, 16, 14, 250, 92, 12);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(`LAP ${Math.min(p.lap, TRACK.laps)}/${TRACK.laps}`, 30, 50);
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = place === 1 ? '#ffd23e' : '#fff';
    ctx.fillText(`${place}${['st', 'nd', 'rd', 'th'][Math.min(place, 4) - 1]}  •  ${p.driver.name}`, 30, 80);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#c8d2dc';
    ctx.fillText(`Waktu ${fmtTime(race.state.time)}`, 30, 100 - 4);
    // Top-right: speed.
    ctx.fillStyle = 'rgba(10,14,18,0.72)';
    roundRect(ctx, VIEW.width - 266, 14, 250, 92, 12);
    ctx.fill();
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(String(kmh), VIEW.width - 76, 62);
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillStyle = '#c8d2dc';
    ctx.fillText('km/h', VIEW.width - 30, 62);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(`Best lap ${fmtTime(p.bestLap)}`, VIEW.width - 30, 90);
    // Speed bar.
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    roundRect(ctx, VIEW.width - 250, 96, 218, 8, 4);
    ctx.fill();
    ctx.fillStyle = p.boosting ? '#40e0ff' : '#ff7a1a';
    roundRect(ctx, VIEW.width - 250, 96, 218 * Math.min(1, Math.abs(p.speed) / CAR.boostMax), 8, 4);
    ctx.fill();
    // Warnings and messages.
    ctx.textAlign = 'center';
    if (p.wrongWay && race.state.phase === PHASE_RACE) {
      ctx.fillStyle = '#ff4d4d';
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.fillText('⚠ ARAH SALAH — PUTAR BALIK', VIEW.width / 2, 150);
    }
    if (race.state.messageTime > 0 && race.state.message) {
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 46px system-ui, sans-serif';
      ctx.globalAlpha = Math.min(1, race.state.messageTime);
      ctx.fillText(race.state.message, VIEW.width / 2, 210);
      ctx.globalAlpha = 1;
    }
    if (p.offTrack && race.state.phase === PHASE_RACE) {
      ctx.fillStyle = '#ffb84d';
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.fillText('KELUAR TRACK — PELAN!', VIEW.width / 2, 180);
    }
    drawMinimap(race);
    // Mute button (top centre-right, clickable).
    buttons.length = 0;
    buttons.push({ id: 'mute', x: VIEW.width - 300, y: 120, w: 30, h: 30 });
    ctx.restore();
  }

  function drawTitle(race) {
    ctx.fillStyle = 'rgba(8,12,20,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 74px system-ui, sans-serif';
    ctx.fillText('SENJA CIRCUIT', VIEW.width / 2, 190);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('Balapan 3 lap • 4 mobil • Siapa tercepat saat senja?', VIEW.width / 2, 236);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = '#d7dee6';
    ctx.fillText('↑ / W gas   •   ↓ / S rem   •   ← → / A D belok   •   R ulangi   •   M suara', VIEW.width / 2, 288);
    ctx.fillText('Klik START atau tekan Enter. Lewati garis finis setelah 3 lap untuk menang.', VIEW.width / 2, 318);
    buttons.length = 0;
    const bw = 260;
    const bh = 64;
    const bx = VIEW.width / 2 - bw / 2;
    const by = 380;
    buttons.push({ id: 'start', x: bx, y: by, w: bw, h: bh });
    ctx.fillStyle = '#ff7a1a';
    roundRect(ctx, bx, by, bw, bh, 14);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('▶  START RACE', VIEW.width / 2, by + 42);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#9fb0bf';
    ctx.fillText('Sirkuit Senja • 3 lap • boost pad biru = ngebut', VIEW.width / 2, by + 108);
  }

  function drawCountdown(race) {
    const n = Math.ceil(race.state.countdown);
    ctx.textAlign = 'center';
    // Dark halo so the big number and hint read over any scenery behind them.
    ctx.fillStyle = 'rgba(8,12,20,0.45)';
    ctx.beginPath();
    ctx.arc(VIEW.width / 2, VIEW.height / 2 - 40, 110, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 120px system-ui, sans-serif';
    ctx.fillText(n > 0 ? String(n) : 'GO!', VIEW.width / 2, VIEW.height / 2 - 40);
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillStyle = '#ffd23e';
    ctx.fillText('Siap-siap… injak gas saat GO!', VIEW.width / 2, VIEW.height / 2 + 10);
  }

  function drawFinished(race) {
    ctx.fillStyle = 'rgba(8,12,20,0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 60px system-ui, sans-serif';
    ctx.fillText('HASIL BALAPAN', VIEW.width / 2, 130);
    const results = race.state.results || [];
    results.forEach((r, i) => {
      const y = 200 + i * 62;
      ctx.fillStyle = i === 0 ? 'rgba(255,210,62,0.25)' : 'rgba(255,255,255,0.08)';
      roundRect(ctx, VIEW.width / 2 - 330, y - 34, 660, 50, 10);
      ctx.fill();
      ctx.fillStyle = r.color;
      ctx.beginPath();
      ctx.arc(VIEW.width / 2 - 300, y - 9, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${r.place}. ${r.name}`, VIEW.width / 2 - 278, y);
      ctx.textAlign = 'right';
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText(`Total ${fmtTime(r.total)}   •   Best ${fmtTime(r.bestLap)}`, VIEW.width / 2 + 310, y);
    });
    buttons.length = 0;
    const bw = 260;
    const bh = 60;
    const bx = VIEW.width / 2 - bw / 2;
    const by = 480;
    buttons.push({ id: 'restart', x: bx, y: by, w: bw, h: bh });
    ctx.fillStyle = '#ff7a1a';
    roundRect(ctx, bx, by, bw, bh, 14);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('↻  BALAPAN LAGI', VIEW.width / 2, by + 39);
    ctx.font = '16px system-ui, sans-serif';
    // Pill behind the hint so it stays readable over the track behind it.
    ctx.fillStyle = 'rgba(8,12,20,0.65)';
    roundRect(ctx, VIEW.width / 2 - 70, by + 70, 140, 26, 13);
    ctx.fill();
    ctx.fillStyle = '#d7dee6';
    ctx.fillText('atau tekan R', VIEW.width / 2, by + 88);
  }

  function render(race) {
    const p = race.player();
    const tx = p.x;
    const ty = p.y;
    camX += (tx - camX) * 0.12;
    camY += (ty - camY) * 0.12;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    ctx.save();
    ctx.translate(VIEW.width / 2, VIEW.height / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);
    drawTrack(race);
    drawSkids(race);
    for (const car of [...race.state.cars].sort((a, b) => (a.driver.human ? 1 : 0) - (b.driver.human ? 1 : 0))) drawCar(ctx, car);
    drawParticles(race);
    ctx.restore();
    if (race.state.phase === PHASE_TITLE) {
      drawHud(race);
      drawTitle(race);
    } else if (race.state.phase === PHASE_COUNTDOWN) {
      drawHud(race);
      drawCountdown(race);
    } else if (race.state.phase === PHASE_FINISHED) {
      drawHud(race);
      drawFinished(race);
    } else {
      drawHud(race);
    }
  }

  function snapCamera(race) {
    camX = race.player().x;
    camY = race.player().y;
  }

  return { render, snapCamera, buttons, fmtTime };
}
