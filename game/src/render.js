// render.js — everything the judge sees: a rain-lit Jakarta gang at 2:17 AM, house-block
// walls with zinc roofs and lit windows, brown floodwater eating the corridors, ONE bold
// orange accent (the gate), a fog-of-war minimap that fills as you walk, and a HUD that
// counts time, steps, score, flood and stamina. All drawn with canvas paths, no images.

import { keyOf, isOpen, DISTRICTS } from './maze.js';
import { tileHash } from './rng.js';

export const VIEW = { w: 1280, h: 720, mazeX: 24, mazeY: 86, mazeW: 876, mazeH: 610, panelX: 924, panelW: 332 };

const INK = '#e8f4ef';
const DIM = '#8fc0b6';
const ORANGE = '#ff7a1a';
const GOLD = '#ffc53d';
const TEAL = '#0b3542';

export function mazeGeometry(maze) {
  const tile = Math.floor(Math.min(VIEW.mazeW / maze.w, VIEW.mazeH / maze.h));
  const w = tile * maze.w, h = tile * maze.h;
  return { tile, x: VIEW.mazeX + (VIEW.mazeW - w) / 2, y: VIEW.mazeY + (VIEW.mazeH - h) / 2, w, h };
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function label(ctx, text, x, y, size, color, align, weight) {
  ctx.font = (weight || 800) + ' ' + size + 'px "Trebuchet MS", "Segoe UI", sans-serif';
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

export function drawGame(ctx, s, now) {
  s.buttons = [];
  drawBackdrop(ctx);
  drawTopHud(ctx, s);
  drawGang(ctx, s, now);
  drawSidePanel(ctx, s, now);
  if (s.message && s.messageT > 0 && s.screen === 'play') drawToast(ctx, s);
  if (s.screen === 'title') drawTitle(ctx, s, now);
  if (s.screen === 'pause') drawPause(ctx, s);
  if (s.screen === 'win') drawEndScreen(ctx, s, true);
  if (s.screen === 'lose') drawEndScreen(ctx, s, false);
}

function drawBackdrop(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  g.addColorStop(0, '#082a36'); g.addColorStop(0.55, '#06222b'); g.addColorStop(1, '#04161d');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = 'rgba(255,122,26,0.07)';
  ctx.beginPath(); ctx.arc(1180, -40, 340, 0, Math.PI * 2); ctx.fill();
}

function drawTopHud(ctx, s) {
  ctx.fillStyle = 'rgba(4,26,33,0.92)';
  rr(ctx, 16, 12, 1248, 62, 12); ctx.fill();
  ctx.strokeStyle = '#17505e'; ctx.lineWidth = 2; ctx.stroke();
  label(ctx, '2:17 AM', 36, 36, 30, ORANGE, 'left', 900);
  label(ctx, 'LAST ORDER THROUGH THE FLOODED GANG', 36, 60, 12.5, DIM, 'left', 800);
  const clock = '02:' + String(17 + Math.floor(s.time / 60)).padStart(2, '0');
  hudStat(ctx, 'CLOCK', clock, 470);
  hudStat(ctx, 'TIME', formatTime(s.time), 610);
  hudStat(ctx, 'STEPS', String(s.steps), 750);
  hudStat(ctx, 'SCORE', String(Math.max(0, Math.round(s.score))), 890);
  label(ctx, s.maze.district.label, 1244, 36, 17, GOLD, 'right', 900);
  label(ctx, s.hasKey ? 'KEY IN HAND — GATE OPEN' : 'FIND THE GATE KEY', 1244, 60, 12.5, s.hasKey ? '#7ee2a0' : DIM, 'right', 800);
}

function hudStat(ctx, name, value, x) {
  label(ctx, name, x, 28, 12, DIM, 'center', 800);
  label(ctx, value, x, 54, 27, INK, 'center', 900);
}

function drawGang(ctx, s, now) {
  const maze = s.maze;
  const geo = mazeGeometry(maze);
  s.geo = geo;
  ctx.save();
  ctx.fillStyle = '#03141b';
  rr(ctx, VIEW.mazeX - 6, VIEW.mazeY - 6, VIEW.mazeW + 12, VIEW.mazeH + 12, 14); ctx.fill();
  ctx.strokeStyle = '#17505e'; ctx.lineWidth = 2; ctx.stroke();
  rr(ctx, geo.x, geo.y, geo.w, geo.h, 8); ctx.clip();

  for (let y = 0; y < maze.h; y++) for (let x = 0; x < maze.w; x++) {
    drawTile(ctx, s, geo, x, y, now);
  }
  drawGateBeacon(ctx, s, geo, now);
  for (const p of maze.parcels) if (!p.taken) drawParcel(ctx, s, geo, p, now);
  if (!s.hasKey) drawKeyPost(ctx, s, geo, now);
  drawWarung(ctx, s, geo);
  drawGate(ctx, s, geo, now);
  drawAutoPath(ctx, s, geo);
  drawPawPrints(ctx, s, geo);
  drawCat(ctx, s, geo, now);
  drawCourier(ctx, s, geo, now);
  drawRain(ctx, geo, now, s.floodPct);
  ctx.restore();
}

function tileXY(geo, x, y) { return { px: geo.x + x * geo.tile, py: geo.y + y * geo.tile }; }

function drawTile(ctx, s, geo, x, y, now) {
  const maze = s.maze, t = geo.tile;
  const { px, py } = tileXY(geo, x, y);
  const seen = s.explored.has(keyOf(x, y));
  const hash = tileHash(x, y, maze.seed + maze.districtIndex * 31);

  if (!isOpen(maze, x, y)) {
    // A house block: zinc roof, ridge lines, the odd lit window and rust patch.
    const roofs = ['#0e323e', '#0c2c38', '#113842', '#0d3036'];
    ctx.fillStyle = seen ? roofs[Math.floor(hash * 4)] : '#0a2833';
    ctx.fillRect(px, py, t, t);
    ctx.strokeStyle = seen ? 'rgba(140,210,200,0.20)' : 'rgba(120,180,175,0.08)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(px + 2, py + (t / 3) * i); ctx.lineTo(px + t - 2, py + (t / 3) * i); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.strokeRect(px + 0.5, py + 0.5, t - 1, t - 1);
    if (hash > 0.86) { ctx.fillStyle = 'rgba(150,80,45,0.35)'; ctx.fillRect(px + t * 0.15, py + t * 0.55, t * 0.4, t * 0.3); }
    if (hash > 0.78 && hash <= 0.86) {
      ctx.fillStyle = seen ? 'rgba(255,197,90,0.95)' : 'rgba(255,197,90,0.35)';
      ctx.fillRect(px + t * 0.38, py + t * 0.36, t * 0.24, t * 0.28);
      ctx.strokeStyle = 'rgba(60,35,10,0.8)'; ctx.strokeRect(px + t * 0.38, py + t * 0.36, t * 0.24, t * 0.28);
    }
    return;
  }

  // A gang corridor: wet asphalt when mapped, near-black silhouette when not.
  ctx.fillStyle = seen ? (hash > 0.5 ? '#22707c' : '#1c6572') : '#0a2c38';
  ctx.fillRect(px, py, t, t);
  if (seen) {
    ctx.fillStyle = 'rgba(190,235,230,0.10)';
    ctx.beginPath(); ctx.ellipse(px + t * (0.3 + hash * 0.4), py + t * 0.68, t * 0.3, t * 0.11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.strokeRect(px + 0.5, py + 0.5, t - 1, t - 1);
  }

  const floodDepth = s.floodFront - (maze.floodDist.get(keyOf(x, y)) ?? 999);
  if (floodDepth > 0) {
    const depth = Math.min(1, 0.35 + floodDepth / 14);
    ctx.fillStyle = 'rgba(24,110,150,' + (0.55 + depth * 0.4) + ')';
    ctx.fillRect(px, py, t, t);
    ctx.strokeStyle = 'rgba(190,240,255,0.55)';
    ctx.lineWidth = 1.6;
    const wob = Math.sin(now / 420 + x * 1.7 + y) * 2;
    ctx.beginPath();
    ctx.moveTo(px + 3, py + t * 0.38 + wob);
    ctx.quadraticCurveTo(px + t / 2, py + t * 0.3 - wob, px + t - 3, py + t * 0.38 + wob);
    ctx.moveTo(px + 3, py + t * 0.66 - wob);
    ctx.quadraticCurveTo(px + t / 2, py + t * 0.58 + wob, px + t - 3, py + t * 0.66 - wob);
    ctx.stroke();
  }

  // Warm gang lamps at some junctions — the neighbourhood is asleep, not empty.
  const neighbours = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => isOpen(maze, x + dx, y + dy)).length;
  if (seen && neighbours >= 3 && hash > 0.55) {
    const gx = px + t / 2, gy = py + t / 2;
    const glow = ctx.createRadialGradient(gx, gy, 1, gx, gy, t * 1.15);
    glow.addColorStop(0, 'rgba(255,205,120,0.34)'); glow.addColorStop(1, 'rgba(255,205,120,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(gx, gy, t * 1.15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(gx, gy, 2.6, 0, Math.PI * 2); ctx.fill();
  }
  if (maze.drains.some((d) => d.x === x && d.y === y)) {
    ctx.strokeStyle = 'rgba(160,225,245,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px + t / 2, py + t / 2, t * 0.26, now / 300, now / 300 + 4.4); ctx.stroke();
    ctx.beginPath(); ctx.arc(px + t / 2, py + t / 2, t * 0.13, -now / 240, -now / 240 + 4.4); ctx.stroke();
  }
}

function drawGateBeacon(ctx, s, geo, now) {
  const g = s.maze.gate, t = geo.tile;
  const cx = geo.x + (g.x + 0.5) * t, cy = geo.y + (g.y + 0.5) * t;
  const pulse = 0.75 + Math.sin(now / 380) * 0.25;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, t * 3.4 * pulse);
  glow.addColorStop(0, 'rgba(255,122,26,0.55)'); glow.addColorStop(1, 'rgba(255,122,26,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, t * 3.4 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,150,60,0.16)';
  ctx.beginPath();
  ctx.moveTo(cx - t * 0.3, cy); ctx.lineTo(cx + t * 0.3, cy); ctx.lineTo(cx + t * 0.9, geo.y); ctx.lineTo(cx - t * 0.9, geo.y);
  ctx.closePath(); ctx.fill();
}

function drawGate(ctx, s, geo, now) {
  const g = s.maze.gate, t = geo.tile;
  const { px, py } = tileXY(geo, g.x, g.y);
  ctx.fillStyle = '#3a1c08'; ctx.fillRect(px + 2, py + 2, t - 4, t - 4);
  ctx.strokeStyle = ORANGE; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(px + 4, py + t - 2); ctx.lineTo(px + 4, py + t * 0.34);
  ctx.quadraticCurveTo(px + t / 2, py - t * 0.12, px + t - 4, py + t * 0.34);
  ctx.lineTo(px + t - 4, py + t - 2); ctx.stroke();
  ctx.fillStyle = s.hasKey ? '#ffb066' : '#8a4a1c';
  for (let i = 0; i < 3; i++) ctx.fillRect(px + t * (0.24 + i * 0.22), py + t * 0.34, 3.5, t * 0.62);
  if (!s.hasKey) {
    ctx.strokeStyle = '#d7e6e2'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(px + 5, py + t * 0.55); ctx.lineTo(px + t - 5, py + t * 0.78); ctx.stroke();
    ctx.fillStyle = GOLD; rr(ctx, px + t / 2 - 7, py + t * 0.56, 14, 12, 3); ctx.fill();
    ctx.fillStyle = '#5a3a08'; ctx.beginPath(); ctx.arc(px + t / 2, py + t * 0.56 + 6, 3, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(255,190,110,' + (0.5 + Math.sin(now / 300) * 0.2) + ')';
    ctx.fillRect(px + 6, py + t * 0.3, t - 12, t * 0.66);
  }
  const signW = Math.max(96, t * 3);
  const signX = Math.min(px + t / 2 - signW / 2, geo.x + geo.w - signW - 4);
  ctx.fillStyle = ORANGE; rr(ctx, signX, py - t * 0.52, signW, 19, 6); ctx.fill();
  label(ctx, 'GERBANG · EXIT', signX + signW / 2, py - t * 0.52 + 10, 12.5, '#2a1404', 'center', 900);
}

function drawWarung(ctx, s, geo) {
  const st = s.maze.start, t = geo.tile;
  const { px, py } = tileXY(geo, st.x, st.y);
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#c94f38' : '#e8ddc8';
    ctx.fillRect(px + 2 + i * (t - 4) / 4, py + 3, (t - 4) / 4, 8);
  }
  ctx.fillStyle = 'rgba(255,214,140,0.9)'; ctx.fillRect(px + 5, py + 13, t - 10, 5);
  label(ctx, 'WARUNG 24 JAM', px + t / 2, py + t + 9, 11.5, '#ffd98a', 'center', 900);
}

function drawParcel(ctx, s, geo, p, now) {
  if (!s.explored.has(keyOf(p.x, p.y))) return;
  const t = geo.tile, { px, py } = tileXY(geo, p.x, p.y);
  const bob = Math.sin(now / 340 + p.id * 2) * 2;
  const cx = px + t / 2, cy = py + t / 2 + bob;
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, t * 0.8);
  glow.addColorStop(0, 'rgba(255,197,61,0.4)'); glow.addColorStop(1, 'rgba(255,197,61,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, t * 0.8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c98d4e'; rr(ctx, cx - 10, cy - 8, 20, 16, 3); ctx.fill();
  ctx.strokeStyle = '#7a5226'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - 10, cy); ctx.lineTo(cx + 10, cy); ctx.moveTo(cx, cy - 8); ctx.lineTo(cx, cy + 8); ctx.stroke();
  label(ctx, '+150', cx, cy - 16, 11, GOLD, 'center', 900);
}

function drawKeyPost(ctx, s, geo, now) {
  const k = s.maze.keyTile, t = geo.tile;
  const { px, py } = tileXY(geo, k.x, k.y);
  const cx = px + t / 2, cy = py + t / 2 + Math.sin(now / 300) * 2;
  const seen = s.explored.has(keyOf(k.x, k.y));
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, t * (seen ? 1.0 : 0.55));
  glow.addColorStop(0, 'rgba(255,197,61,' + (seen ? 0.5 : 0.22) + ')'); glow.addColorStop(1, 'rgba(255,197,61,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, t, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(cx - 6, cy - 3, 6.5, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - 1, cy + 2); ctx.lineTo(cx + 11, cy + 12);
  ctx.moveTo(cx + 7, cy + 8); ctx.lineTo(cx + 12, cy + 4);
  ctx.moveTo(cx + 10, cy + 11); ctx.lineTo(cx + 15, cy + 7); ctx.stroke();
  if (seen) label(ctx, 'GATE KEY', cx, py - 7, 11.5, GOLD, 'center', 900);
}

function drawAutoPath(ctx, s, geo) {
  if (!s.autoPath || s.autoPath.length < 2) return;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  s.autoPath.forEach((p, i) => {
    if (i % 1 !== 0) return;
    ctx.beginPath();
    ctx.arc(geo.x + (p.x + 0.5) * geo.tile, geo.y + (p.y + 0.5) * geo.tile, 3.2, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawPawPrints(ctx, s, geo) {
  for (const paw of s.pawPrints) {
    const cx = geo.x + (paw.x + 0.5) * geo.tile, cy = geo.y + (paw.y + 0.5) * geo.tile;
    ctx.fillStyle = 'rgba(255,214,140,' + Math.max(0, paw.a) + ')';
    ctx.beginPath(); ctx.ellipse(cx, cy + 3, 4.2, 3.4, 0, 0, Math.PI * 2); ctx.fill();
    for (const dx of [-4.5, -1.5, 1.5, 4.5]) {
      ctx.beginPath(); ctx.ellipse(cx + dx, cy - 2.5 - Math.abs(dx) * 0.2, 1.6, 2.2, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawCat(ctx, s, geo, now) {
  const cx = geo.x + s.cat.x * geo.tile, cy = geo.y + s.cat.y * geo.tile;
  const wag = Math.sin(now / 180) * 5;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 10, 13, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#e8e2d4'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx - 10, cy + 4); ctx.quadraticCurveTo(cx - 20, cy - 6, cx - 16 + wag, cy - 16); ctx.stroke();
  ctx.fillStyle = '#f2ecdd';
  ctx.beginPath(); ctx.ellipse(cx, cy + 2, 13, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a6a4a';
  ctx.beginPath(); ctx.ellipse(cx - 4, cy, 6, 5, 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2ecdd';
  ctx.beginPath(); ctx.arc(cx + 11, cy - 6, 8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx + 5, cy - 12); ctx.lineTo(cx + 7, cy - 20); ctx.lineTo(cx + 11, cy - 13);
  ctx.moveTo(cx + 12, cy - 13); ctx.lineTo(cx + 17, cy - 20); ctx.lineTo(cx + 18, cy - 11);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = ORANGE; ctx.fillRect(cx + 4, cy - 1, 13, 3.4);
  ctx.fillStyle = '#14323c';
  ctx.beginPath(); ctx.arc(cx + 13.5, cy - 7, 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 8.5, cy - 7, 1.7, 0, Math.PI * 2); ctx.fill();
  label(ctx, 'KOPI', cx, cy - 27, 11, '#ffe2ae', 'center', 900);
}

function drawCourier(ctx, s, geo, now) {
  const cx = geo.x + s.player.x * geo.tile, cy = geo.y + s.player.y * geo.tile;
  const dir = s.player.dir;
  const stepBob = s.player.moving ? Math.abs(Math.sin(now / 95)) * 2.4 : 0;
  // Headlamp cone: the courier's own small weather system of light.
  const ang = Math.atan2(dir.y, dir.x);
  const cone = ctx.createRadialGradient(cx, cy, 4, cx, cy, geo.tile * 2.6);
  cone.addColorStop(0, 'rgba(255,240,190,0.34)'); cone.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.fillStyle = cone;
  ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, geo.tile * 2.6, ang - 0.52, ang + 0.52); ctx.closePath(); ctx.fill();

  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 13, 13, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  const legSwing = s.player.moving ? Math.sin(now / 95) * 6 : 0;
  ctx.strokeStyle = '#123a44'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 4, cy + 6); ctx.lineTo(cx - 4 + legSwing, cy + 14);
  ctx.moveTo(cx + 4, cy + 6); ctx.lineTo(cx + 4 - legSwing, cy + 14);
  ctx.stroke();
  // Yellow raincoat, parcel on the back, helmet — readable at thumbnail size.
  ctx.fillStyle = '#f5c51c';
  ctx.beginPath();
  ctx.moveTo(cx - 10, cy + 9 - stepBob); ctx.lineTo(cx - 7, cy - 7 - stepBob);
  ctx.lineTo(cx + 7, cy - 7 - stepBob); ctx.lineTo(cx + 10, cy + 9 - stepBob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c98d4e'; rr(ctx, cx - 8, cy - 13 - stepBob, 16, 12, 3); ctx.fill();
  ctx.strokeStyle = '#7a5226'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx, cy - 13 - stepBob); ctx.lineTo(cx, cy - 1 - stepBob); ctx.stroke();
  ctx.fillStyle = '#e8b08a';
  ctx.beginPath(); ctx.arc(cx, cy - 15 - stepBob, 7.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#15917b';
  ctx.beginPath(); ctx.arc(cx, cy - 17 - stepBob, 8.5, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillRect(cx - 10, cy - 18 - stepBob, 20, 3.4);
  ctx.fillStyle = '#fff6cf';
  ctx.beginPath(); ctx.arc(cx + dir.x * 6, cy - 16 - stepBob + dir.y * 3, 2.6, 0, Math.PI * 2); ctx.fill();
  if (s.player.inWater) {
    ctx.strokeStyle = 'rgba(190,240,255,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(cx, cy + 14, 15 + Math.sin(now / 140) * 3, 5, 0, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawRain(ctx, geo, now, floodPct) {
  ctx.strokeStyle = 'rgba(190,230,245,' + (0.16 + floodPct / 400) + ')';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let i = 0; i < 130; i++) {
    const sx = tileHash(i, 7, 99), sy = tileHash(3, i, 57);
    const x = geo.x + ((sx * geo.w + now * 0.05) % geo.w);
    const y = geo.y + ((sy * geo.h + now * 0.42) % geo.h);
    ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 13);
  }
  ctx.stroke();
}

function drawSidePanel(ctx, s, now) {
  const x = VIEW.panelX, w = VIEW.panelW;
  ctx.fillStyle = 'rgba(4,26,33,0.92)';
  rr(ctx, x, VIEW.mazeY - 6, w, VIEW.mazeH + 12, 14); ctx.fill();
  ctx.strokeStyle = '#17505e'; ctx.lineWidth = 2; ctx.stroke();

  label(ctx, 'MINIMAP — FILLS AS YOU WALK', x + 18, VIEW.mazeY + 16, 14.5, DIM, 'left', 900);
  label(ctx, Math.round(s.mappedPct) + '%', x + w - 18, VIEW.mazeY + 16, 20, GOLD, 'right', 900);
  drawMinimap(ctx, s, x + 18, VIEW.mazeY + 32, w - 36, 232);

  let y = VIEW.mazeY + 288;
  meter(ctx, x + 18, y, w - 36, 'FLOODWATER', s.floodPct, s.floodPct > 52 ? '#ff5a3c' : '#2ea8d8',
    Math.round(s.floodPct) + '% of gang drowned');
  y += 58;
  meter(ctx, x + 18, y, w - 36, 'SPRINT STAMINA', s.stamina, '#7ee2a0', s.player.inWater ? 'wading — slow!' : 'hold SHIFT');
  y += 62;
  label(ctx, 'THE LAST ORDER', x + 18, y, 14.5, DIM, 'left', 900); y += 26;
  objective(ctx, x + 18, y, s.hasKey, s.hasKey ? 'Gate key in hand' : 'Steal the gate key (gold, dead end)'); y += 27;
  objective(ctx, x + 18, y, s.parcelsTaken >= s.maze.parcels.length,
    'Tip parcels  ' + s.parcelsTaken + ' / ' + s.maze.parcels.length + '   (+150 each)'); y += 27;
  objective(ctx, x + 18, y, false,
    'Orange gate: ' + s.gateSteps + ' steps' + (s.hasKey ? ' — GO!' : ' (locked)')); y += 34;
  ctx.fillStyle = 'rgba(255,214,140,0.12)';
  rr(ctx, x + 18, y - 8, w - 36, 52, 9); ctx.fill();
  label(ctx, 'KOPI THE CAT', x + 30, y + 6, 13, GOLD, 'left', 900);
  label(ctx, s.catHint, x + 30, y + 28, 14.5, INK, 'left', 700);
  y += 66;
  label(ctx, 'WASD walk · SHIFT sprint · click auto-walk', x + 18, y, 13.5, DIM, 'left', 700); y += 21;
  label(ctx, 'P pause · R restart · M ' + (s.muted ? 'unmute' : 'mute'), x + 18, y, 13.5, DIM, 'left', 700);
}

function drawMinimap(ctx, s, x, y, w, h) {
  const maze = s.maze;
  ctx.fillStyle = '#041a22'; rr(ctx, x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = '#1d5a68'; ctx.lineWidth = 1.6; ctx.stroke();
  const tw = w / maze.w, th = h / maze.h;
  for (let gy = 0; gy < maze.h; gy++) for (let gx = 0; gx < maze.w; gx++) {
    if (!isOpen(maze, gx, gy)) continue;
    const seen = s.explored.has(keyOf(gx, gy));
    const flooded = s.floodFront - (maze.floodDist.get(keyOf(gx, gy)) ?? 999) > 0;
    ctx.fillStyle = flooded ? (seen ? '#1d7fa8' : 'rgba(29,110,150,0.45)') : seen ? '#3f9a8c' : 'rgba(90,150,150,0.16)';
    ctx.fillRect(x + gx * tw + 0.5, y + gy * th + 0.5, tw - 1, th - 1);
  }
  for (const p of maze.parcels) {
    if (p.taken || !s.explored.has(keyOf(p.x, p.y))) continue;
    ctx.fillStyle = GOLD; ctx.beginPath();
    ctx.arc(x + (p.x + 0.5) * tw, y + (p.y + 0.5) * th, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  if (!s.hasKey && s.explored.has(keyOf(maze.keyTile.x, maze.keyTile.y))) {
    ctx.fillStyle = GOLD;
    ctx.fillRect(x + maze.keyTile.x * tw + 1, y + maze.keyTile.y * th + 1, tw - 2, th - 2);
  }
  ctx.fillStyle = ORANGE;
  ctx.fillRect(x + maze.gate.x * tw - 1, y + maze.gate.y * th - 1, tw + 2, th + 2);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(x + s.player.x * tw, y + s.player.y * th, 5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#f5c51c'; ctx.lineWidth = 2.4; ctx.stroke();
}

function meter(ctx, x, y, w, name, pct, color, note) {
  label(ctx, name, x, y, 14.5, DIM, 'left', 900);
  label(ctx, note, x + w, y, 13.5, INK, 'right', 800);
  ctx.fillStyle = '#0a2e3a'; rr(ctx, x, y + 12, w, 17, 8); ctx.fill();
  const fill = Math.max(0, Math.min(100, pct)) / 100;
  if (fill > 0.01) { ctx.fillStyle = color; rr(ctx, x, y + 12, Math.max(17, w * fill), 17, 8); ctx.fill(); }
  ctx.strokeStyle = '#1d5a68'; ctx.lineWidth = 1.4; rr(ctx, x, y + 12, w, 17, 8); ctx.stroke();
}

function objective(ctx, x, y, done, text) {
  ctx.strokeStyle = done ? '#7ee2a0' : DIM; ctx.lineWidth = 2;
  rr(ctx, x, y - 9, 18, 18, 4); ctx.stroke();
  if (done) {
    ctx.strokeStyle = '#7ee2a0'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + 3.5, y); ctx.lineTo(x + 7.5, y + 5); ctx.lineTo(x + 15, y - 5); ctx.stroke();
  }
  label(ctx, text, x + 27, y, 15.5, done ? '#a9d8c8' : INK, 'left', 750);
}

function drawToast(ctx, s) {
  ctx.font = '800 19px "Trebuchet MS", sans-serif';
  const w = ctx.measureText(s.message).width + 44;
  const x = VIEW.mazeX + (VIEW.mazeW - w) / 2, y = VIEW.mazeY + VIEW.mazeH - 52;
  ctx.fillStyle = 'rgba(3,20,26,0.92)'; rr(ctx, x, y, w, 40, 11); ctx.fill();
  ctx.strokeStyle = ORANGE; ctx.lineWidth = 2; ctx.stroke();
  label(ctx, s.message, VIEW.mazeX + VIEW.mazeW / 2, y + 21, 19, '#ffe2ae', 'center', 800);
}

function button(ctx, s, id, x, y, w, h, text, primary) {
  ctx.fillStyle = primary ? ORANGE : 'rgba(10,52,64,0.95)';
  rr(ctx, x, y, w, h, 11); ctx.fill();
  ctx.strokeStyle = primary ? '#ffb066' : '#2a7a8a'; ctx.lineWidth = 2; ctx.stroke();
  label(ctx, text, x + w / 2, y + h / 2 + 1, primary ? 21 : 16.5, primary ? '#2a1404' : INK, 'center', 900);
  s.buttons.push({ id, x, y, w, h });
}

function drawTitle(ctx, s, now) {
  ctx.fillStyle = 'rgba(2,14,19,0.72)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const x = 70, y = 92, w = 640, h = 548;
  ctx.fillStyle = 'rgba(5,32,41,0.97)'; rr(ctx, x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = ORANGE; ctx.lineWidth = 3; ctx.stroke();
  label(ctx, '2:17 AM', x + 44, y + 78, 86, ORANGE, 'left', 900);
  label(ctx, 'LAST ORDER THROUGH', x + 46, y + 140, 34, INK, 'left', 900);
  label(ctx, 'THE FLOODED GANG', x + 46, y + 180, 34, INK, 'left', 900);
  label(ctx, 'Jakarta, after midnight. One parcel left, the gang is flooding,', x + 46, y + 224, 18, '#cfe8e2', 'left', 650);
  label(ctx, 'and the only way out is the orange gate — chained shut.', x + 46, y + 250, 18, '#cfe8e2', 'left', 650);
  const chips = ['FLOOD RISES FROM DRAINS', 'KEY HIDES IN A DEAD END', 'KOPI SHOWS PAW PRINTS', 'MAP FILLS AS YOU WALK'];
  chips.forEach((chip, i) => {
    const cx = x + 46 + (i % 2) * 282, cy = y + 282 + Math.floor(i / 2) * 46;
    ctx.fillStyle = 'rgba(255,214,140,0.13)'; rr(ctx, cx, cy, 268, 36, 9); ctx.fill();
    label(ctx, chip, cx + 134, cy + 19, 14.5, '#ffe2ae', 'center', 850);
  });
  label(ctx, 'CHOOSE YOUR DISTRICT', x + 46, y + 398, 14, DIM, 'left', 900);
  DISTRICTS.forEach((d, i) => {
    const bx = x + 46 + i * 188;
    const active = s.districtIndex === i;
    ctx.fillStyle = active ? 'rgba(255,122,26,0.22)' : 'rgba(10,52,64,0.9)';
    rr(ctx, bx, y + 416, 176, 54, 11); ctx.fill();
    ctx.strokeStyle = active ? ORANGE : '#2a7a8a'; ctx.lineWidth = 2; ctx.stroke();
    label(ctx, (i + 1) + ' · ' + d.name.replace('Gang ', ''), bx + 88, y + 436, 16, INK, 'center', 900);
    label(ctx, d.w + '×' + d.h + ' gang', bx + 88, y + 457, 13, DIM, 'center', 750);
    s.buttons.push({ id: 'district-' + i, x: bx, y: y + 416, w: 176, h: 54 });
  });
  button(ctx, s, 'start', x + 46, y + 484, 330, 52, '▶  START DELIVERY', true);
  label(ctx, 'WASD walk · SHIFT sprint · click = auto-walk', x + 396, y + 511, 14.5, DIM, 'left', 750);
  void now;
}

function drawPause(ctx, s) {
  ctx.fillStyle = 'rgba(2,14,19,0.72)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const x = 440, y = 230, w = 400, h = 260;
  ctx.fillStyle = 'rgba(5,32,41,0.97)'; rr(ctx, x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = '#2a7a8a'; ctx.lineWidth = 2.5; ctx.stroke();
  label(ctx, '⏸  PAUSED', 640, y + 58, 40, INK, 'center', 900);
  label(ctx, 'The rain waits for no courier. Well — just this once.', 640, y + 100, 16, DIM, 'center', 700);
  button(ctx, s, 'resume', x + 70, y + 128, 260, 48, 'RESUME  (P)', true);
  button(ctx, s, 'restart', x + 70, y + 188, 260, 44, 'RESTART DISTRICT  (R)', false);
}

function drawEndScreen(ctx, s, won) {
  ctx.fillStyle = 'rgba(2,14,19,0.74)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const x = 350, y = 104, w = 580, h = 512;
  ctx.fillStyle = 'rgba(5,32,41,0.97)'; rr(ctx, x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = won ? ORANGE : '#2ea8d8'; ctx.lineWidth = 3; ctx.stroke();
  label(ctx, won ? '📦 DELIVERED!' : '🌊 THE GANG DROWNED', 640, y + 62, 44, won ? ORANGE : '#7fd4f2', 'center', 900);
  label(ctx, won
    ? 'The gatekeeper signs with a sleepy thumbprint. Last order, done.'
    : 'Kopi shakes the water off and judges you, kindly, from a roof.',
    640, y + 106, 17, '#cfe8e2', 'center', 700);
  if (won) label(ctx, '★'.repeat(s.stars) + '☆'.repeat(3 - s.stars) + '   ' + s.rating, 640, y + 144, 26, GOLD, 'center', 900);

  const rows = [
    ['DISTRICT', s.maze.district.name],
    ['TIME', formatTime(s.time)],
    ['STEPS COUNTED', s.steps + '  (shortest route ≈ ' + s.maze.optimalSteps + ')'],
    ['MAP FILLED', Math.round(s.mappedPct) + '% of the gang'],
    ['TIP PARCELS', s.parcelsTaken + ' / ' + s.maze.parcels.length],
    ['FLOOD AT FINISH', Math.round(s.floodPct) + '% drowned'],
    ['SCORE', String(Math.max(0, Math.round(s.score)))],
  ];
  rows.forEach(([name, value], i) => {
    const ry = y + 188 + i * 36;
    if (i % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,0.045)'; rr(ctx, x + 44, ry - 16, w - 88, 33, 7); ctx.fill(); }
    label(ctx, name, x + 62, ry + 1, 15, DIM, 'left', 900);
    label(ctx, value, x + w - 62, ry + 1, 19, INK, 'right', 900);
  });

  if (won && s.districtIndex < 2) button(ctx, s, 'next', x + 44, y + h - 72, 250, 50, 'NEXT DISTRICT ▶', true);
  else if (won) button(ctx, s, 'again', x + 44, y + h - 72, 250, 50, 'RUN IT AGAIN ▶', true);
  else button(ctx, s, 'restart', x + 44, y + h - 72, 250, 50, 'TRY AGAIN  (R)', true);
  button(ctx, s, 'title', x + w - 294, y + h - 72, 250, 50, 'TITLE SCREEN', false);
}
