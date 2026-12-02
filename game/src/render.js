// Senja Circuit rendering: a camera that follows your car, the dusk-lit track
// with its kerbs and boost pads, the four numbered cars, and a HUD that stays
// readable when the screenshot is shrunk — lap, position, speed, timer, minimap.
import { BOOST_PADS, CAR, HALF_WIDTH, LAPS, PALETTE, VIEW, WORLD } from './config.js';
import { placeOf, positions } from './race.js';
import { mulberry32, range } from './random.js';
import { wrapIndex } from './track.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function fmtTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

// The camera eases toward the player and never shows outside the world.
export function createCamera() {
  return { x: WORLD.width / 2, y: WORLD.height / 2 };
}

// Jump the camera straight onto the player: staged screenshots get one frame,
// so there is no time for the ease to converge.
export function snapCamera(camera, race) {
  const target = cameraTarget(race);
  camera.x = target.x;
  camera.y = target.y;
}

function cameraTarget(race) {
  const p = race.cars[0];
  return {
    x: clamp(p.x, VIEW.width / 2, WORLD.width - VIEW.width / 2),
    y: clamp(p.y, VIEW.height / 2, WORLD.height - VIEW.height / 2),
  };
}

export function drawRace(ctx, race, camera, dt) {
  const target = cameraTarget(race);
  camera.x += (target.x - camera.x) * Math.min(1, dt * 6);
  camera.y += (target.y - camera.y) * Math.min(1, dt * 6);
  const ox = VIEW.width / 2 - camera.x;
  const oy = VIEW.height / 2 - camera.y;

  drawGrass(ctx, race.seed);
  ctx.save();
  ctx.translate(ox, oy);
  drawTrack(ctx, race);
  drawScenery(ctx, race);
  drawBoostPads(ctx, race);
  drawStartLine(ctx, race);
  for (const car of race.cars) drawCar(ctx, car);
  ctx.restore();

  drawHud(ctx, race);
  drawOverlays(ctx, race);
}

function drawGrass(ctx, seed) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  g.addColorStop(0, '#8a6a3f');
  g.addColorStop(0.45, PALETTE.grassLight);
  g.addColorStop(1, PALETTE.grassDark);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Soft dusk patches so the grass is not one flat colour.
  const rng = mulberry32(seed * 31 + 7);
  ctx.globalAlpha = 0.12;
  for (let i = 0; i < 26; i += 1) {
    ctx.fillStyle = i % 2 ? '#5d8a38' : '#a8894e';
    ctx.beginPath();
    ctx.ellipse(range(rng, 0, VIEW.width), range(rng, 0, VIEW.height), range(rng, 50, 130), range(rng, 30, 80), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function trackPath(ctx, race) {
  const pts = race.track.points;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

function drawTrack(ctx, race) {
  // Asphalt ribbon, then a darker rim, then red-white kerb blocks on both
  // edges and a dashed centre line down the middle.
  trackPath(ctx, race);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = PALETTE.asphaltEdge;
  ctx.lineWidth = HALF_WIDTH * 2 + 14;
  ctx.stroke();
  ctx.strokeStyle = PALETTE.asphalt;
  ctx.lineWidth = HALF_WIDTH * 2;
  ctx.stroke();

  const pts = race.track.points;
  for (let i = 0; i < pts.length; i += 4) {
    const s = pts[i];
    for (const side of [-1, 1]) {
      const nx = -Math.sin(s.angle) * side;
      const ny = Math.cos(s.angle) * side;
      ctx.fillStyle = (Math.floor(i / 4) % 2 === 0) ? PALETTE.kerbRed : PALETTE.kerbWhite;
      ctx.save();
      ctx.translate(s.x + nx * (HALF_WIDTH + 2), s.y + ny * (HALF_WIDTH + 2));
      ctx.rotate(s.angle);
      ctx.fillRect(-7, -7, 14, 14);
      ctx.restore();
    }
  }

  trackPath(ctx, race);
  ctx.strokeStyle = PALETTE.line;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 36]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

function drawScenery(ctx, race) {
  const { trees, tyres, stands } = race.scenery;
  for (const t of trees) {
    ctx.fillStyle = '#2c4a22';
    ctx.beginPath();
    ctx.arc(t.x + 4, t.y + 5, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ['#3f6b2f', '#4a7a35', '#356b2a'][t.hue];
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 220, 130, 0.25)';
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const t of tyres) {
    ctx.fillStyle = '#1d1d22';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a3a42';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of stands) {
    ctx.save();
    ctx.translate(s.x, s.y);
    // Keep the name readable: stands on a leftward stretch are flipped.
    const rot = Math.cos(s.angle) < 0 ? s.angle + Math.PI : s.angle;
    ctx.rotate(rot);
    ctx.fillStyle = '#5a4632';
    ctx.fillRect(-s.w / 2, -s.h / 2, s.w, s.h);
    ctx.fillStyle = '#7a5c40';
    for (let r = 0; r < 3; r += 1) {
      ctx.fillRect(-s.w / 2 + 6, -s.h / 2 + 6 + r * 15, s.w - 12, 10);
    }
    ctx.fillStyle = '#ffb03a';
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SENJA GRANDSTAND', 0, -s.h / 2 - 8);
    ctx.restore();
  }
}

// Cyan boost strips across the ribbon, with chevrons pointing the way.
function drawBoostPads(ctx, race) {
  for (const pad of BOOST_PADS) {
    const c = race.track.points[wrapIndex(pad.sample, race.track.count)];
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.angle);
    ctx.fillStyle = 'rgba(39, 224, 255, 0.34)';
    ctx.fillRect(-pad.length / 2, -HALF_WIDTH + 6, pad.length, HALF_WIDTH * 2 - 12);
    ctx.strokeStyle = PALETTE.boost;
    ctx.lineWidth = 3;
    ctx.strokeRect(-pad.length / 2, -HALF_WIDTH + 6, pad.length, HALF_WIDTH * 2 - 12);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    for (let k = -1; k <= 1; k += 1) {
      const cx = k * 26;
      ctx.beginPath();
      ctx.moveTo(cx - 10, -26);
      ctx.lineTo(cx + 8, 0);
      ctx.lineTo(cx - 10, 26);
      ctx.lineTo(cx + 2, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawStartLine(ctx, race) {
  const s = race.track.points[0];
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle);
  const rows = 2;
  const cols = 8;
  const cw = (HALF_WIDTH * 2) / cols;
  const ch = 13;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f2e8';
      ctx.fillRect(-ch + r * ch, -HALF_WIDTH + c * cw, ch, cw);
    }
  }
  ctx.restore();
}

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Boost flame behind the car.
  if (car.boostT > 0) {
    ctx.fillStyle = 'rgba(39, 224, 255, 0.85)';
    ctx.beginPath();
    ctx.moveTo(-CAR.length / 2, -9);
    ctx.lineTo(-CAR.length / 2 - 26 - Math.random() * 10, 0);
    ctx.lineTo(-CAR.length / 2, 9);
    ctx.closePath();
    ctx.fill();
  }
  // Body: rounded rectangle with a darker outline, nose to the right.
  ctx.fillStyle = car.driver.dark;
  roundRect(ctx, -CAR.length / 2 - 2, -CAR.width / 2 - 2, CAR.length + 4, CAR.width + 4, 9);
  ctx.fill();
  ctx.fillStyle = car.driver.color;
  roundRect(ctx, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 8);
  ctx.fill();
  // Windshield, roof number and rear wing.
  ctx.fillStyle = 'rgba(20, 30, 50, 0.85)';
  roundRect(ctx, 2, -CAR.width / 2 + 4, 12, CAR.width - 8, 4);
  ctx.fill();
  ctx.fillStyle = car.driver.dark;
  ctx.fillRect(-CAR.length / 2 - 1, -CAR.width / 2 - 3, 7, CAR.width + 6);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.driver.number), -4, 0);
  // Headlights.
  ctx.fillStyle = '#fff6c8';
  ctx.beginPath();
  ctx.arc(CAR.length / 2 - 2, -7, 2.4, 0, Math.PI * 2);
  ctx.arc(CAR.length / 2 - 2, 7, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Your car gets a floating marker so it is easy to find in a pack.
  if (car.driver.player) {
    ctx.save();
    ctx.translate(car.x, car.y - 34);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(-8, -2);
    ctx.lineTo(8, -2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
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

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.hudBg;
  ctx.strokeStyle = PALETTE.hudLine;
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
}

function drawHud(ctx, race) {
  const player = race.cars[0];
  const place = placeOf(race, player);
  const speedKmh = Math.round(Math.abs(player.speed) * 0.45);

  // Top-left: lap and position, big enough to read at a glance.
  panel(ctx, 16, 14, 218, 108);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 32, 54);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillText(`${ordinal(place)}  ·  ${player.driver.name.toUpperCase()} #${player.driver.number}`, 32, 90);
  ctx.font = '15px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('SENJA CIRCUIT', 32, 110);

  // Top-right: race timer and best lap.
  panel(ctx, VIEW.width - 234, 14, 218, 108);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillText(fmtTime(race.time), VIEW.width - 32, 52);
  ctx.font = '15px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('TIME', VIEW.width - 32, 74);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText(`BEST ${fmtTime(player.bestLap)}`, VIEW.width - 32, 102);

  // Bottom-right: speed, huge, with a bar.
  panel(ctx, VIEW.width - 234, VIEW.height - 104, 218, 88);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 52px Arial, sans-serif';
  ctx.fillText(String(speedKmh), VIEW.width - 96, VIEW.height - 34);
  ctx.font = 'bold 16px Arial, sans-serif';
  ctx.fillStyle = PALETTE.accent;
  ctx.fillText('km/h', VIEW.width - 32, VIEW.height - 34);
  const ratio = clamp(Math.abs(player.speed) / CAR.boostMax, 0, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(VIEW.width - 218, VIEW.height - 24, 186, 8);
  ctx.fillStyle = player.boostT > 0 ? PALETTE.boost : PALETTE.accent;
  ctx.fillRect(VIEW.width - 218, VIEW.height - 24, 186 * ratio, 8);

  // Bottom-left: minimap with every car on it.
  drawMinimap(ctx, race);

  // Bottom-centre: quiet control hints while racing.
  if (race.phase === 'racing') {
    ctx.textAlign = 'center';
    ctx.font = '13px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText('↑ gas · ↓ brake · ← → steer · P pause · M mute', VIEW.width / 2, VIEW.height - 12);
  }

  // Flash warnings: wrong way and off track.
  if (race.messageT > 0 && race.message) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px Arial, sans-serif';
    ctx.fillStyle = race.message.includes('WRONG') ? '#ff5340' : '#ffd23a';
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 6;
    ctx.strokeText(race.message, VIEW.width / 2, 168);
    ctx.fillText(race.message, VIEW.width / 2, 168);
  }
}

function drawMinimap(ctx, race) {
  const mw = 232;
  const mh = 148;
  const mx = 16;
  const my = VIEW.height - mh - 16;
  panel(ctx, mx, my, mw, mh);
  const scale = Math.min((mw - 24) / WORLD.width, (mh - 24) / WORLD.height);
  const ox = mx + 12 + (mw - 24 - WORLD.width * scale) / 2;
  const oy = my + 12 + (mh - 24 - WORLD.height * scale) / 2;
  const pts = race.track.points;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(ox + pts[0].x * scale, oy + pts[0].y * scale);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(ox + pts[i].x * scale, oy + pts[i].y * scale);
  ctx.closePath();
  ctx.stroke();
  // Start line tick on the minimap.
  const s = pts[0];
  ctx.strokeStyle = PALETTE.accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(ox + s.x * scale - 6, oy + s.y * scale);
  ctx.lineTo(ox + s.x * scale + 6, oy + s.y * scale);
  ctx.stroke();
  for (const car of race.cars) {
    ctx.fillStyle = car.driver.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car.driver.player ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.driver.player) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  ctx.textAlign = 'left';
  ctx.font = 'bold 12px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText('MAP', mx + 10, my + 16);
}

function drawOverlays(ctx, race) {
  if (race.phase === 'title') drawTitle(ctx, race);
  else if (race.phase === 'countdown') drawCountdown(ctx, race);
  else if (race.phase === 'finished') drawResults(ctx, race);
  if (race.paused && (race.phase === 'racing' || race.phase === 'countdown')) {
    ctx.fillStyle = 'rgba(10, 8, 20, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 64px Arial, sans-serif';
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
    ctx.font = '20px Arial, sans-serif';
    ctx.fillText('Press P to resume', VIEW.width / 2, VIEW.height / 2 + 44);
  }
}

function drawTitle(ctx, race) {
  ctx.fillStyle = 'rgba(16, 10, 32, 0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 84px Arial, sans-serif';
  ctx.fillText('SENJA CIRCUIT', VIEW.width / 2, 210);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillText('A top-down sunset race · 3 laps · 4 drivers · boost pads', VIEW.width / 2, 258);
  ctx.font = '19px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('Beat Rani, Bimo and Sari around the golden-hour loop.', VIEW.width / 2, 296);
  ctx.fillText('Stay on the asphalt — the grass is slow, and the kerbs bite.', VIEW.width / 2, 324);

  const order = positions(race);
  ctx.font = 'bold 18px Arial, sans-serif';
  order.forEach((car, i) => {
    const y = 380 + i * 30;
    ctx.fillStyle = car.driver.color;
    ctx.beginPath();
    ctx.arc(VIEW.width / 2 - 130, y - 6, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'left';
    ctx.fillText(`#${car.driver.number}  ${car.driver.name}`, VIEW.width / 2 - 112, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText(car.driver.player ? 'YOU' : 'AI RIVAL', VIEW.width / 2 + 150, y);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 30px Arial, sans-serif';
  const blink = Math.floor(performance.now() / 500) % 2 === 0;
  if (blink) ctx.fillText('PRESS ENTER TO RACE', VIEW.width / 2, 560);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '16px Arial, sans-serif';
  ctx.fillText('↑ / W gas · ↓ / S brake · ← → / A D steer · P pause · M mute · R restart', VIEW.width / 2, 606);
}

function drawCountdown(ctx, race) {
  const n = Math.ceil(race.countdownT);
  const label = race.countdownT > 0.2 ? String(Math.max(1, n)) : 'GO!';
  ctx.textAlign = 'center';
  ctx.font = 'bold 150px Arial, sans-serif';
  ctx.fillStyle = label === 'GO!' ? '#7dff5e' : PALETTE.accent;
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.lineWidth = 10;
  ctx.strokeText(label, VIEW.width / 2, VIEW.height / 2 + 50);
  ctx.fillText(label, VIEW.width / 2, VIEW.height / 2 + 50);
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('GET READY', VIEW.width / 2, VIEW.height / 2 + 110);
}

function drawResults(ctx, race) {
  ctx.fillStyle = 'rgba(16, 10, 32, 0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 56px Arial, sans-serif';
  ctx.fillText('RACE COMPLETE', VIEW.width / 2, 130);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '20px Arial, sans-serif';
  const winner = race.results[0];
  ctx.fillText(`${winner.name} #${winner.number} takes the win in ${fmtTime(winner.total)}`, VIEW.width / 2, 168);

  const x = VIEW.width / 2 - 300;
  const y0 = 210;
  const rowH = 46;
  const headH = 48;
  panel(ctx, x, y0, 600, headH + rowH * 4 + 16);
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.textAlign = 'left';
  ctx.fillText('PLACE', x + 24, y0 + 30);
  ctx.fillText('DRIVER', x + 110, y0 + 30);
  ctx.textAlign = 'right';
  ctx.fillText('TOTAL', x + 470, y0 + 30);
  ctx.fillText('BEST LAP', x + 576, y0 + 30);
  race.results.forEach((r, i) => {
    const y = y0 + headH + 28 + i * rowH;
    if (r.name === 'Kamu') {
      ctx.fillStyle = 'rgba(255, 176, 58, 0.16)';
      ctx.fillRect(x + 8, y - 26, 584, rowH - 6);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.fillText(ordinal(r.place), x + 24, y);
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(x + 96, y - 8, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.fillText(`#${r.number} ${r.name}`, x + 118, y);
    ctx.textAlign = 'right';
    ctx.font = '22px Arial, sans-serif';
    ctx.fillText(fmtTime(r.total), x + 470, y);
    ctx.fillText(fmtTime(r.bestLap), x + 576, y);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 26px Arial, sans-serif';
  const blink = Math.floor(performance.now() / 500) % 2 === 0;
  if (blink) ctx.fillText('PRESS R OR ENTER TO RACE AGAIN', VIEW.width / 2, y0 + headH + rowH * 4 + 58);
}
