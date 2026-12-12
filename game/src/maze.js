// maze.js — the flooded gang itself: three Jakarta districts, a braided maze of house
// blocks, a locked orange gate, a gate key hidden in a dead end, tip parcels, drains the
// flood spreads from, and breadth-first routes for the cat, the mouse and the distance meter.

import { makeRng, rngInt, rngShuffle } from './rng.js';

export const DISTRICTS = [
  { name: 'Gang Melati', label: 'DISTRICT 1 · GANG MELATI', w: 23, h: 17, floodSeconds: 165, braid: 7, parcels: 3,
    story: 'Rain since midnight. The warung keeper hands you the last parcel of the night.' },
  { name: 'Gang Kenanga', label: 'DISTRICT 2 · GANG KENANGA', w: 27, h: 19, floodSeconds: 150, braid: 9, parcels: 4,
    story: 'Deeper in, the drains sing first. Kopi the gang cat knows which alleys drown last.' },
  { name: 'Gang Cempaka', label: 'DISTRICT 3 · GANG CEMPAKA', w: 31, h: 21, floodSeconds: 138, braid: 11, parcels: 5,
    story: 'The last gate in the kampung, and the water is already at your ankles. Run kind, run quick.' },
];

export const WALL = 1;
export const OPEN = 0;

export function keyOf(x, y) { return x + ',' + y; }
export function inBounds(maze, x, y) { return x >= 0 && y >= 0 && x < maze.w && y < maze.h; }
export function isOpen(maze, x, y) { return inBounds(maze, x, y) && maze.grid[y][x] === OPEN; }

// Recursive-backtracker over odd cells, then braid: knock extra walls through so the gang
// has loops like a real kampung — a wrong turn costs time and dry shoes, not the whole run.
export function generateGangMaze(districtIndex, seed) {
  const d = DISTRICTS[districtIndex];
  const rng = makeRng(seed * 7919 + districtIndex * 104729 + 217);
  const grid = [];
  for (let y = 0; y < d.h; y++) grid.push(new Array(d.w).fill(WALL));

  const stack = [[1, d.h - 2]];
  grid[d.h - 2][1] = OPEN;
  const dirs = [[2, 0], [-2, 0], [0, 2], [0, -2]];
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = dirs.filter(([dx, dy]) => {
      const nx = cx + dx, ny = cy + dy;
      return nx > 0 && ny > 0 && nx < d.w - 1 && ny < d.h - 1 && grid[ny][nx] === WALL;
    });
    if (!options.length) { stack.pop(); continue; }
    const [dx, dy] = options[Math.floor(rng() * options.length)];
    grid[cy + dy / 2][cx + dx / 2] = OPEN;
    grid[cy + dy][cx + dx] = OPEN;
    stack.push([cx + dx, cy + dy]);
  }

  let braided = 0, guard = 0;
  while (braided < d.braid && guard++ < 400) {
    const x = rngInt(rng, 1, d.w - 2), y = rngInt(rng, 1, d.h - 2);
    if (grid[y][x] !== WALL) continue;
    const horiz = grid[y][x - 1] === OPEN && grid[y][x + 1] === OPEN && grid[y - 1][x] === WALL && grid[y + 1][x] === WALL;
    const vert = grid[y - 1][x] === OPEN && grid[y + 1][x] === OPEN && grid[y][x - 1] === WALL && grid[y][x + 1] === WALL;
    if (horiz || vert) { grid[y][x] = OPEN; braided++; }
  }

  const maze = { w: d.w, h: d.h, grid, district: d, districtIndex, seed };
  maze.start = { x: 1, y: d.h - 2 };
  maze.gate = { x: d.w - 2, y: 1 };
  grid[maze.gate.y][maze.gate.x] = OPEN;

  const fromStart = bfsDistances(maze, maze.start);
  const deadEnds = [];
  let corridors = 0;
  for (let y = 1; y < d.h - 1; y++) for (let x = 1; x < d.w - 1; x++) {
    if (grid[y][x] !== OPEN) continue;
    corridors++;
    const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => grid[y + dy][x + dx] === OPEN).length;
    if (n === 1 && !(x === maze.start.x && y === maze.start.y) && !(x === maze.gate.x && y === maze.gate.y)) {
      deadEnds.push({ x, y, dist: fromStart.get(keyOf(x, y)) || 0 });
    }
  }
  maze.corridors = corridors;

  // The gate key sleeps in the farthest dead end that is not on the gate's doorstep:
  // you must leave the obvious route, which is where the flood and the cat earn their keep.
  const sorted = deadEnds.slice().sort((a, b) => b.dist - a.dist);
  const gateDist = fromStart.get(keyOf(maze.gate.x, maze.gate.y)) || 0;
  maze.keyTile = sorted.find((t) => Math.abs(t.x - maze.gate.x) + Math.abs(t.y - maze.gate.y) > 4) || sorted[0] || { x: 1, y: 1 };
  const fromKey = bfsDistances(maze, maze.keyTile);
  maze.optimalSteps = (fromStart.get(keyOf(maze.keyTile.x, maze.keyTile.y)) || 0) + (fromKey.get(keyOf(maze.gate.x, maze.gate.y)) || 0);
  void gateDist;

  const parcelSpots = rngShuffle(rng, deadEnds.filter((t) =>
    !(t.x === maze.keyTile.x && t.y === maze.keyTile.y) && t.dist > 6));
  maze.parcels = parcelSpots.slice(0, d.parcels).map((t, i) => ({ x: t.x, y: t.y, id: i, taken: false }));

  // Drains: low corners of the gang where brown water first bubbles up.
  const drainCandidates = [];
  for (let y = 1; y < d.h - 1; y++) for (let x = 1; x < d.w - 1; x++) {
    if (grid[y][x] === OPEN && (x < 4 || y > d.h - 5 || (x > d.w - 6 && y > d.h - 6))) {
      if (!(x === maze.start.x && y === maze.start.y)) drainCandidates.push({ x, y });
    }
  }
  maze.drains = rngShuffle(rng, drainCandidates).slice(0, 3);
  maze.floodDist = floodDistances(maze);
  maze.maxFloodDist = Math.max(...maze.floodDist.values());
  return maze;
}

export function bfsDistances(maze, from) {
  const dist = new Map([[keyOf(from.x, from.y), 0]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    const cd = dist.get(keyOf(cur.x, cur.y));
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!isOpen(maze, nx, ny) || dist.has(keyOf(nx, ny))) continue;
      dist.set(keyOf(nx, ny), cd + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

// Shortest corridor route, used by click-to-walk, Kopi's paw prints and the gate meter.
export function bfsPath(maze, from, to) {
  if (!isOpen(maze, to.x, to.y)) return [];
  const prev = new Map([[keyOf(from.x, from.y), null]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    if (cur.x === to.x && cur.y === to.y) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!isOpen(maze, nx, ny) || prev.has(keyOf(nx, ny))) continue;
      prev.set(keyOf(nx, ny), cur);
      queue.push({ x: nx, y: ny });
    }
  }
  if (!prev.has(keyOf(to.x, to.y))) return [];
  const path = [];
  let cur = to;
  while (cur) { path.push(cur); cur = prev.get(keyOf(cur.x, cur.y)); }
  return path.reverse();
}

// How many corridor steps floodwater needs to reach each tile from the nearest drain.
export function floodDistances(maze) {
  const dist = new Map();
  const queue = [];
  for (const d of maze.drains) { dist.set(keyOf(d.x, d.y), 0); queue.push(d); }
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    const cd = dist.get(keyOf(cur.x, cur.y));
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!isOpen(maze, nx, ny) || dist.has(keyOf(nx, ny))) continue;
      dist.set(keyOf(nx, ny), cd + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

export function nearestOpenTile(maze, tx, ty) {
  if (isOpen(maze, tx, ty)) return { x: tx, y: ty };
  for (let r = 1; r < 6; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (isOpen(maze, tx + dx, ty + dy)) return { x: tx + dx, y: ty + dy };
    }
  }
  return maze.start;
}
