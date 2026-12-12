// main.js — "2:17 AM — Last Order Through the Flooded Gang".
// You are Jakarta's night courier: fetch the gate key from a dead end, grab tip parcels,
// follow Kopi the cat's paw prints, and reach the one orange gate before the flood
// drowns 68% of the gang. State machine, movement, flood clock and scoring live here;
// maze.js builds the gang, render.js draws it, audio.js synthesizes the rain.

import { generateGangMaze, bfsPath, keyOf, isOpen, nearestOpenTile, DISTRICTS } from './maze.js';
import { drawGame, mazeGeometry } from './render.js';
import { CourierInput } from './input.js';
import { RainAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = new RainAudio();
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 217) || 217;

const s = {
  screen: 'title', districtIndex: 0, seed,
  maze: null, geo: null, buttons: [],
  player: { x: 1.5, y: 1.5, dir: { x: 1, y: 0 }, moving: false, inWater: false },
  cat: { x: 2.5, y: 1.5 }, catHint: 'Kopi is listening to the drains…',
  explored: new Set(), autoPath: [], pawPrints: [],
  time: 0, steps: 0, score: 0, stamina: 100,
  hasKey: false, parcelsTaken: 0, gateSteps: 0, mappedPct: 0,
  floodFront: -2, floodPct: 0, message: '', messageT: 0,
  stars: 0, rating: '', muted: false, shotMode: false,
  lastTile: '', pawTimer: 3, lockedCooldown: 0, thunderTimer: 26, statTimer: 0,
};

function startRun(districtIndex, keepScreen) {
  s.districtIndex = districtIndex;
  s.maze = generateGangMaze(districtIndex, seed);
  s.player.x = s.maze.start.x + 0.5;
  s.player.y = s.maze.start.y + 0.5;
  s.player.dir = { x: 1, y: 0 };
  s.cat.x = s.player.x + 0.9; s.cat.y = s.player.y - 0.4;
  s.explored = new Set();
  s.autoPath = []; s.pawPrints = [];
  s.time = 0; s.steps = 0; s.stamina = 100;
  s.hasKey = false; s.parcelsTaken = 0;
  s.floodFront = -2.5; s.floodPct = 0;
  s.message = s.maze.district.story; s.messageT = 5.2;
  s.lastTile = keyOf(s.maze.start.x, s.maze.start.y);
  s.pawTimer = 2.4; s.lockedCooldown = 0;
  revealAround(s.player.x, s.player.y, 2.7);
  refreshStats(true);
  if (!keepScreen) s.screen = 'play';
}

function revealAround(cx, cy, radius) {
  const x0 = Math.floor(cx - radius), x1 = Math.floor(cx + radius);
  const y0 = Math.floor(cy - radius), y1 = Math.floor(cy + radius);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (x < 0 || y < 0 || x >= s.maze.w || y >= s.maze.h) continue;
    if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= radius) s.explored.add(keyOf(x, y));
  }
}

function playerTile() { return { x: Math.floor(s.player.x), y: Math.floor(s.player.y) }; }

function refreshStats(force) {
  let mapped = 0, flooded = 0;
  for (let y = 0; y < s.maze.h; y++) for (let x = 0; x < s.maze.w; x++) {
    if (!isOpen(s.maze, x, y)) continue;
    if (s.explored.has(keyOf(x, y))) mapped++;
    if (s.floodFront - (s.maze.floodDist.get(keyOf(x, y)) ?? 999) > 0) flooded++;
  }
  s.mappedPct = (mapped / s.maze.corridors) * 100;
  s.floodPct = (flooded / s.maze.corridors) * 100;
  const target = s.hasKey ? s.maze.gate : s.maze.keyTile;
  const route = bfsPath(s.maze, playerTile(), target);
  s.gateSteps = Math.max(0, bfsPath(s.maze, playerTile(), s.maze.gate).length - 1);
  s.targetSteps = Math.max(0, route.length - 1);
  const base = 600 + s.districtIndex * 300;
  s.score = base + s.parcelsTaken * 150 + (s.hasKey ? 200 : 0)
    + Math.round(s.mappedPct * 2) - Math.round(s.time * 2) - Math.round(s.steps * 0.5);
  if (force) audio.setRainLevel(s.floodPct / 100);
}

function say(text, seconds) { s.message = text; s.messageT = seconds || 3.6; }

function collide(nx, ny) {
  const r = 0.31;
  for (let ty = Math.floor(ny - r); ty <= Math.floor(ny + r); ty++) {
    for (let tx = Math.floor(nx - r); tx <= Math.floor(nx + r); tx++) {
      if (isOpen(s.maze, tx, ty)) continue;
      const closestX = Math.max(tx, Math.min(nx, tx + 1));
      const closestY = Math.max(ty, Math.min(ny, ty + 1));
      if (Math.hypot(nx - closestX, ny - closestY) < r) return true;
    }
  }
  return false;
}

function movePlayer(dt) {
  let vx = 0, vy = 0;
  const dir = input.direction();
  if (dir.dx || dir.dy) {
    s.autoPath = [];
    const len = Math.hypot(dir.dx, dir.dy);
    vx = dir.dx / len; vy = dir.dy / len;
  } else if (s.autoPath.length) {
    const next = s.autoPath[0];
    const tx = next.x + 0.5, ty = next.y + 0.5;
    const dx = tx - s.player.x, dy = ty - s.player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.09) s.autoPath.shift();
    else { vx = dx / dist; vy = dy / dist; }
  }

  const tile = playerTile();
  s.player.inWater = s.floodFront - (s.maze.floodDist.get(keyOf(tile.x, tile.y)) ?? 999) > 0;
  const wantsSprint = input.sprinting() && (vx || vy) && s.stamina > 1;
  if (wantsSprint) s.stamina = Math.max(0, s.stamina - dt * 30);
  else s.stamina = Math.min(100, s.stamina + dt * (s.player.inWater ? 7 : 15));

  let speed = wantsSprint ? 7.1 : 4.7;
  if (s.player.inWater) speed *= 0.55;
  s.player.moving = Boolean(vx || vy);
  if (!s.player.moving) return;
  s.player.dir = { x: vx, y: vy };

  const nx = s.player.x + vx * speed * dt;
  const ny = s.player.y + vy * speed * dt;
  if (!collide(nx, s.player.y)) s.player.x = nx;
  if (!collide(s.player.x, ny)) s.player.y = ny;

  const nowTile = playerTile();
  const k = keyOf(nowTile.x, nowTile.y);
  if (k !== s.lastTile) {
    s.lastTile = k;
    s.steps++;
    if (s.steps % 2 === 0) audio.splash(s.player.inWater);
  }
  revealAround(s.player.x, s.player.y, wantsSprint ? 2.3 : 2.7);
}

function updateCat(dt) {
  const tx = s.player.x - s.player.dir.x * 0.85;
  const ty = s.player.y - s.player.dir.y * 0.85 + 0.25;
  const dx = tx - s.cat.x, dy = ty - s.cat.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 0.25) {
    const speed = Math.min(6.4, dist * 3.2);
    const nx = s.cat.x + (dx / dist) * speed * dt;
    const ny = s.cat.y + (dy / dist) * speed * dt;
    if (!collide(nx, ny)) { s.cat.x = nx; s.cat.y = ny; }
    else if (!collide(nx, s.cat.y)) s.cat.x = nx;
    else if (!collide(s.cat.x, ny)) s.cat.y = ny;
    else { s.cat.x = s.player.x + 0.7; s.cat.y = s.player.y; }
  }
  for (const paw of s.pawPrints) paw.a -= dt * 0.16;
  s.pawPrints = s.pawPrints.filter((p) => p.a > 0);

  s.pawTimer -= dt;
  if (s.pawTimer <= 0 && s.screen === 'play') {
    s.pawTimer = 6;
    const target = s.hasKey ? s.maze.gate : s.maze.keyTile;
    const route = bfsPath(s.maze, playerTile(), target);
    s.pawPrints = route.slice(1, 7).map((p) => ({ x: p.x, y: p.y, a: 0.95 }));
    s.catHint = s.hasKey
      ? '“Mrrp.” Orange gate, ' + s.gateSteps + ' steps. Follow the paws!'
      : '“Mrrp.” Key first — ' + s.targetSteps + ' steps that way.';
    audio.meow();
  }
}

function checkPickupsAndGate() {
  const tile = playerTile();
  for (const p of s.maze.parcels) {
    if (!p.taken && p.x === tile.x && p.y === tile.y) {
      p.taken = true; s.parcelsTaken++;
      say('Tip parcel secured  +150   (' + s.parcelsTaken + '/' + s.maze.parcels.length + ')');
      audio.parcelChime();
      refreshStats(true);
    }
  }
  if (!s.hasKey && s.maze.keyTile.x === tile.x && s.maze.keyTile.y === tile.y) {
    s.hasKey = true;
    say('GATE KEY! Now run for the orange GERBANG — ' + s.gateSteps + ' steps.');
    audio.keyJingle();
    s.pawTimer = 0.4;
    refreshStats(true);
  }
  if (s.maze.gate.x === tile.x && s.maze.gate.y === tile.y) {
    if (s.hasKey) winRun();
    else if (s.lockedCooldown <= 0) {
      s.lockedCooldown = 2.4;
      say('Chained shut. The gold gate key sleeps in a dead end — follow Kopi.');
      audio.lockedRattle();
    }
  }
}

function winRun() {
  const dryBonus = Math.round((68 - s.floodPct) * 6);
  const parcelBonus = s.parcelsTaken === s.maze.parcels.length ? 250 : 0;
  s.score += 500 + dryBonus + parcelBonus;
  const par = s.maze.district.floodSeconds * 0.62;
  s.stars = s.time <= par && s.parcelsTaken >= s.maze.parcels.length - 1 ? 3 : s.time <= par * 1.5 ? 2 : 1;
  s.rating = s.stars === 3 ? 'LEGEND OF THE GANG' : s.stars === 2 ? 'DRY SHOES, WARM HEART' : 'DELIVERED, EVENTUALLY';
  s.screen = 'win';
  audio.gateOpen();
}

function loseRun() {
  s.screen = 'lose';
  audio.floodLose();
}

function update(dt) {
  if (s.screen !== 'play' || s.shotMode) return;
  s.time += dt;
  s.messageT = Math.max(0, s.messageT - dt);
  s.lockedCooldown = Math.max(0, s.lockedCooldown - dt);
  const floodRate = (s.maze.maxFloodDist + 8) / s.maze.district.floodSeconds;
  s.floodFront += floodRate * dt;
  movePlayer(dt);
  updateCat(dt);
  checkPickupsAndGate();
  s.statTimer -= dt;
  if (s.statTimer <= 0) { s.statTimer = 0.22; refreshStats(true); }
  s.thunderTimer -= dt;
  if (s.thunderTimer <= 0) { s.thunderTimer = 24 + (s.steps % 17); audio.thunder(); }
  if (s.floodPct >= 68 && s.screen === 'play') loseRun();
}

function handleButton(id) {
  audio.ensureStarted(); audio.uiClick();
  if (id === 'start') startRun(s.districtIndex);
  else if (id.startsWith('district-')) { s.districtIndex = Number(id.slice(9)); startRun(s.districtIndex, true); s.screen = 'title'; }
  else if (id === 'resume') s.screen = 'play';
  else if (id === 'restart') startRun(s.districtIndex);
  else if (id === 'next') startRun(Math.min(2, s.districtIndex + 1));
  else if (id === 'again') startRun(0);
  else if (id === 'title') { startRun(s.districtIndex, true); s.screen = 'title'; }
}

const input = new CourierInput(canvas, {
  onAnyInput() { if (!s.shotMode) audio.ensureStarted(); },
  onKey(k) {
    if (k === 'm') { s.muted = audio.toggleMute(); say(s.muted ? 'Sound off — rain only in your heart.' : 'Sound on.'); return; }
    if (s.screen === 'title') {
      if (k === 'enter' || k === ' ') startRun(s.districtIndex);
      if (['1', '2', '3'].includes(k)) { s.districtIndex = Number(k) - 1; startRun(s.districtIndex, true); s.screen = 'title'; }
    } else if (s.screen === 'play') {
      if (k === 'p' || k === 'escape') s.screen = 'pause';
      if (k === 'r') startRun(s.districtIndex);
    } else if (s.screen === 'pause') {
      if (k === 'p' || k === 'escape' || k === 'enter') s.screen = 'play';
      if (k === 'r') startRun(s.districtIndex);
    } else if (s.screen === 'win') {
      if (k === 'enter' || k === ' ') handleButton(s.districtIndex < 2 ? 'next' : 'again');
      if (k === 'r') startRun(s.districtIndex);
    } else if (s.screen === 'lose') {
      if (k === 'enter' || k === 'r' || k === ' ') startRun(s.districtIndex);
    }
  },
  onClick(x, y) {
    for (const b of s.buttons) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { handleButton(b.id); return; }
    }
    if (s.screen !== 'play') return;
    const geo = s.geo || mazeGeometry(s.maze);
    const tx = Math.floor((x - geo.x) / geo.tile);
    const ty = Math.floor((y - geo.y) / geo.tile);
    if (tx < 0 || ty < 0 || tx >= s.maze.w || ty >= s.maze.h) return;
    const target = nearestOpenTile(s.maze, tx, ty);
    const route = bfsPath(s.maze, playerTile(), target);
    if (route.length > 1) {
      s.autoPath = route.slice(1);
      say('Auto-walking ' + (route.length - 1) + ' steps — any WASD key takes back control.', 2.4);
    }
  },
});

// ---- Screenshot staging (?shot=cover|title|flood|win): real game state, posed mid-run
// so the maker's screenshots show the systems honestly instead of a menu and a prayer.
function setFloodPct(targetPct) {
  const dists = [...s.maze.floodDist.values()].sort((a, b) => a - b);
  s.floodFront = dists[Math.min(dists.length - 1, Math.floor(dists.length * targetPct / 100))] + 0.5;
}
function revealAlong(route, upto) {
  route.slice(0, upto).forEach((p) => revealAround(p.x + 0.5, p.y + 0.5, 2.7));
}
function poseOnRoute(route, fraction) {
  const i = Math.min(route.length - 1, Math.floor(route.length * fraction));
  const p = route[i];
  s.player.x = p.x + 0.5; s.player.y = p.y + 0.5;
  const next = route[Math.min(route.length - 1, i + 1)];
  s.player.dir = { x: Math.sign(next.x - p.x) || 1, y: Math.sign(next.y - p.y) };
  s.cat.x = s.player.x - s.player.dir.x * 0.9;
  s.cat.y = s.player.y - s.player.dir.y * 0.9 + 0.3;
  revealAlong(route, i + 1);
  return i;
}
function setupShot(name) {
  s.shotMode = true;
  if (name === 'title') {
    startRun(0, true); s.screen = 'title';
    const route = bfsPath(s.maze, s.maze.start, s.maze.keyTile);
    revealAlong(route, Math.floor(route.length * 0.55));
    setFloodPct(18);
    refreshStats(true);
    return;
  }
  if (name === 'flood') {
    startRun(2, true); s.screen = 'play';
    const route = bfsPath(s.maze, s.maze.start, s.maze.keyTile);
    poseOnRoute(route, 0.45);
    s.maze.parcels.slice(0, 3).forEach((p) => { p.taken = true; s.explored.add(keyOf(p.x, p.y)); });
    s.parcelsTaken = 3; s.time = 104; s.steps = 141; s.stamina = 26;
    setFloodPct(57);
    s.player.inWater = true;
    s.pawPrints = bfsPath(s.maze, playerTile(), s.maze.keyTile).slice(1, 7).map((p) => ({ x: p.x, y: p.y, a: 0.95 }));
    s.catHint = '“Mrrp!” Key first — the drains are winning.';
    say('Flood at your knees — sprint the dry gang, follow Kopi!', 99);
    refreshStats(true);
    return;
  }
  if (name === 'win') {
    startRun(1, true); s.screen = 'play';
    const toKey = bfsPath(s.maze, s.maze.start, s.maze.keyTile);
    const toGate = bfsPath(s.maze, s.maze.keyTile, s.maze.gate);
    revealAlong(toKey, toKey.length); revealAlong(toGate, toGate.length);
    s.player.x = s.maze.gate.x + 0.5; s.player.y = s.maze.gate.y + 0.5;
    s.cat.x = s.player.x - 1; s.cat.y = s.player.y + 0.4;
    s.hasKey = true;
    s.maze.parcels.forEach((p, i) => { if (i < 3) { p.taken = true; s.explored.add(keyOf(p.x, p.y)); } });
    s.parcelsTaken = 3; s.time = 88; s.steps = toKey.length + toGate.length + 14; s.stamina = 54;
    setFloodPct(31);
    refreshStats(true);
    winRun();
    return;
  }
  // cover: district 2, key in hand, halfway to the orange gate, flood visible behind.
  startRun(1, true); s.screen = 'play';
  const toKey = bfsPath(s.maze, s.maze.start, s.maze.keyTile);
  const toGate = bfsPath(s.maze, s.maze.keyTile, s.maze.gate);
  revealAlong(toKey, toKey.length);
  const i = poseOnRoute(toGate, 0.52);
  s.hasKey = true;
  s.maze.parcels.slice(0, 2).forEach((p) => { p.taken = true; s.explored.add(keyOf(p.x, p.y)); });
  s.parcelsTaken = 2; s.time = 74; s.steps = toKey.length + i + 9; s.stamina = 68;
  setFloodPct(36);
  s.autoPath = toGate.slice(i + 1, i + 9);
  s.pawPrints = toGate.slice(i + 1, i + 7).map((p) => ({ x: p.x, y: p.y, a: 0.95 }));
  s.catHint = '“Mrrp.” Orange gate ahead — follow the paws!';
  say('Gate key in hand — Kopi smells the orange gate!', 99);
  refreshStats(true);
}

const shot = params.get('shot');
if (shot) setupShot(shot);
else { startRun(0, true); s.screen = 'title'; }

window.__floodedGang = s;
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  drawGame(ctx, s, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
void DISTRICTS;
