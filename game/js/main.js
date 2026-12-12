// Emberwick: The Sunken Garden — game state, rules and the main loop.
// You are the lantern keeper. Each garden is a seeded maze: gather its 3
// Moon Seeds to unlock the glowing EXIT gate before lantern time runs out.
// Click any cell and the keeper pathfinds there; walk with WASD or arrows;
// SPACE spends a lantern flare (lights the map, stuns Gloom Wisps), SHIFT
// dashes on stamina. A wisp's touch costs 10 seconds and sends you back to
// your last checkpoint — wrong turns have a price, and the map remembers.

import { generateMaze, findPath, distanceField, computeParSteps, pickSpreadCells, makeSeededRandom, cellKey, openNeighbours } from './maze.js';
import { GardenAudio } from './audio.js';
import { GardenInput } from './input.js';
import {
  STAGE, mazeGeometry, canvasPointToCell, cellCenter,
  drawBackdrop, drawTopHud, drawMazeScene, drawSidePanel,
  drawTitleScreen, drawPauseScreen, drawLevelComplete, drawGameOver, drawVictory,
} from './render.js';

const LEVEL_PLANS = [
  { cols: 15, rows: 11, wisps: 1, thorns: 4, braid: 0.16 },
  { cols: 17, rows: 13, wisps: 2, thorns: 6, braid: 0.14 },
  { cols: 19, rows: 13, wisps: 2, thorns: 8, braid: 0.13 },
  { cols: 21, rows: 15, wisps: 3, thorns: 10, braid: 0.12 },
  { cols: 25, rows: 17, wisps: 4, thorns: 12, braid: 0.11 },
];
const KEEPER_SPEED = 4.3; // cells per second
const KEEPER_RADIUS = 0.3;

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const audio = new GardenAudio();

const params = new URLSearchParams(window.location.search);
const seedBase = Number.parseInt(params.get('seed') ?? '', 10) || 20261212;
const startLevel = Math.min(5, Math.max(1, Number.parseInt(params.get('level') ?? '', 10) || 1));

const game = {
  state: 'title', // title | playing | paused | levelComplete | gameOver | victory
  now: 0,
  level: startLevel,
  endless: false,
  score: 0,
  scoreAtLevelStart: 0,
  totalStars: 0,
  totalSteps: 0,
  muted: false,
  showRouteGuide: true, // H hides the dotted route for a memory-only run
  fireflies: [],
  particles: [],
  message: '',
  messageUntil: 0,
};
for (let i = 0; i < 46; i++) {
  game.fireflies.push({
    x: Math.random() * STAGE.width,
    y: Math.random() * STAGE.height,
    size: 1 + Math.random() * 2.2,
    speed: 0.6 + Math.random() * 1.6,
    phase: Math.random() * Math.PI * 2,
  });
}

function say(message, seconds = 2.6) {
  game.message = message;
  game.messageUntil = game.now + seconds;
}

function wallSegments(maze) {
  const segments = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const cell = maze.cells[y][x];
      if (cell.walls.n) segments.push([x - 0.5, y - 0.5, x + 0.5, y - 0.5]);
      if (cell.walls.w) segments.push([x - 0.5, y - 0.5, x - 0.5, y + 0.5]);
      if (y === maze.rows - 1 && cell.walls.s) segments.push([x - 0.5, y + 0.5, x + 0.5, y + 0.5]);
      if (x === maze.cols - 1 && cell.walls.e) segments.push([x + 0.5, y - 0.5, x + 0.5, y + 0.5]);
    }
  }
  return segments;
}

function planForLevel(level) {
  if (level <= LEVEL_PLANS.length) return LEVEL_PLANS[level - 1];
  const extra = level - LEVEL_PLANS.length;
  return {
    cols: Math.min(27, 25 + extra),
    rows: Math.min(19, 17 + extra),
    wisps: Math.min(6, 4 + Math.ceil(extra / 2)),
    thorns: 12 + extra * 2,
    braid: 0.1,
  };
}

function startLevelRun(level) {
  const plan = planForLevel(level);
  const random = makeSeededRandom(seedBase + level * 7919);
  const maze = generateMaze(plan.cols, plan.rows, seedBase + level * 104729, plan.braid);
  const start = { x: 0, y: plan.rows - 1 };
  // The gate stands at the far end of the garden by walking distance,
  // never on the top row, so its EXIT sign always fits on screen.
  const distances = distanceField(maze, start.x, start.y);
  let exit = { x: plan.cols - 1, y: 1 };
  let exitDistance = -1;
  for (let y = 1; y < plan.rows; y++) {
    for (let x = 0; x < plan.cols; x++) {
      const d = distances.get(cellKey(x, y)) ?? 0;
      if (d > exitDistance) {
        exitDistance = d;
        exit = { x, y };
      }
    }
  }
  const seedCells = pickSpreadCells(maze, start, 3, random, [exit]);
  const thornCells = pickSpreadCells(maze, start, plan.thorns, random, [exit, ...seedCells])
    .filter((c) => (distances.get(cellKey(c.x, c.y)) ?? 0) > 4);
  const wispCells = pickSpreadCells(maze, start, plan.wisps, random, [exit, ...seedCells])
    .filter((c) => (distances.get(cellKey(c.x, c.y)) ?? 0) > 8);

  game.level = level;
  game.maze = maze;
  game.walls = wallSegments(maze);
  game.start = start;
  game.exit = exit;
  game.seeds = seedCells.map((c) => ({ ...c, taken: false }));
  game.seedsHeld = 0;
  game.gateOpen = false;
  game.thorns = new Set(thornCells.map((c) => cellKey(c.x, c.y)));
  game.wisps = wispCells.map((c, i) => ({
    x: c.x, y: c.y, target: null, phase: i * 1.7, stunnedUntil: 0, decideAt: 0, lastCell: null,
  }));
  game.player = {
    x: start.x, y: start.y, facingX: 1, moving: false,
    walkPhase: 0, invulnerableUntil: 0, cellX: start.x, cellY: start.y,
  };
  game.checkpoint = { ...start };
  game.explored = new Set();
  game.trail = [{ ...start }];
  game.route = null;
  game.steps = 0;
  game.wispHits = 0;
  game.par = computeParSteps(maze, start, seedCells, exit);
  game.timeTotal = Math.round(45 + game.par * 1.35);
  game.timeLeft = game.timeTotal;
  game.flares = 2;
  game.flareUntil = 0;
  game.stamina = 1;
  game.scoreAtLevelStart = game.score;
  game.levelStats = null;
  game.lockedHintAt = 0;
  game.footstepAt = 0;
  game.thornHintAt = 0;
  revealAround(start.x, start.y, 2.7);
}

function revealAround(cx, cy, radius) {
  const r = Math.ceil(radius);
  for (let y = Math.max(0, Math.floor(cy) - r); y <= Math.min(game.maze.rows - 1, Math.floor(cy) + r); y++) {
    for (let x = Math.max(0, Math.floor(cx) - r); x <= Math.min(game.maze.cols - 1, Math.floor(cx) + r); x++) {
      if (Math.hypot(x - cx, y - cy) <= radius) game.explored.add(cellKey(x, y));
    }
  }
}

function burstParticles(cellX, cellY, color, count = 22, speed = 90) {
  const geo = mazeGeometry(game.maze);
  const c = cellCenter(geo, cellX, cellY);
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const velocity = (0.3 + Math.random() * 0.7) * speed;
    game.particles.push({
      x: c.x, y: c.y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity - 26,
      born: game.now,
      life: 0.55 + Math.random() * 0.6,
      size: 2 + Math.random() * 3.4,
      color,
    });
  }
}

// Circle-versus-wall-segment push-out: the keeper slides along mossy stone
// instead of sticking, so corners feel forgiving.
function collideWithWalls(player) {
  for (const [x1, y1, x2, y2] of game.walls) {
    if (Math.abs(x1 - player.x) > 1.4 && Math.abs(x2 - player.x) > 1.4) continue;
    if (Math.abs(y1 - player.y) > 1.4 && Math.abs(y2 - player.y) > 1.4) continue;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lengthSq = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((player.x - x1) * dx + (player.y - y1) * dy) / lengthSq));
    const nearX = x1 + t * dx;
    const nearY = y1 + t * dy;
    const distX = player.x - nearX;
    const distY = player.y - nearY;
    const dist = Math.hypot(distX, distY);
    if (dist > 0 && dist < KEEPER_RADIUS) {
      player.x = nearX + (distX / dist) * KEEPER_RADIUS;
      player.y = nearY + (distY / dist) * KEEPER_RADIUS;
    } else if (dist === 0) {
      player.x += KEEPER_RADIUS;
    }
  }
  player.x = Math.max(-0.5 + KEEPER_RADIUS, Math.min(game.maze.cols - 0.5 - KEEPER_RADIUS, player.x));
  player.y = Math.max(-0.5 + KEEPER_RADIUS, Math.min(game.maze.rows - 0.5 - KEEPER_RADIUS, player.y));
}

function setRouteTo(cell) {
  const from = { x: Math.round(game.player.x), y: Math.round(game.player.y) };
  const path = findPath(game.maze, from.x, from.y, cell.x, cell.y);
  if (!path || path.length < 2) {
    game.route = null;
    return;
  }
  game.route = path;
  audio.playUiClick();
}

function spendFlare() {
  if (game.state !== 'playing') return;
  if (game.flares <= 0) {
    say('No flares left — a Moon Seed grants one.');
    return;
  }
  game.flares -= 1;
  game.flareUntil = game.now + 1.1;
  revealAround(game.player.x, game.player.y, 6.5);
  let stunned = 0;
  for (const wisp of game.wisps) {
    if (Math.hypot(wisp.x - game.player.x, wisp.y - game.player.y) <= 6.5) {
      wisp.stunnedUntil = game.now + 3.5;
      stunned += 1;
    }
  }
  burstParticles(game.player.x, game.player.y, '#ffe9a8', 34, 150);
  audio.playFlare();
  say(stunned > 0 ? `Flare! ${stunned} wisp${stunned === 1 ? '' : 's'} stunned.` : 'Flare! The map drinks the light.');
}

function collectSeed(seed) {
  seed.taken = true;
  game.seedsHeld += 1;
  game.score += 150;
  game.flares = Math.min(5, game.flares + 1);
  game.checkpoint = { x: seed.x, y: seed.y };
  burstParticles(seed.x, seed.y, '#ffe9a8', 30, 110);
  audio.playSeedChime(game.seedsHeld);
  if (game.seedsHeld >= 3) {
    game.gateOpen = true;
    revealAround(game.exit.x, game.exit.y, 2.2);
    burstParticles(game.exit.x, game.exit.y, '#7dff9a', 40, 130);
    audio.playGateUnlock();
    say('The EXIT gate is open — follow the green light!', 3.6);
  } else {
    say(`Moon Seed ${game.seedsHeld}/3 gathered (+150, +1 flare). Checkpoint set.`);
  }
}

function wispTouch(wisp) {
  game.wispHits += 1;
  game.timeLeft = Math.max(0, game.timeLeft - 10);
  game.player.x = game.checkpoint.x;
  game.player.y = game.checkpoint.y;
  game.player.cellX = game.checkpoint.x;
  game.player.cellY = game.checkpoint.y;
  game.player.invulnerableUntil = game.now + 4;
  game.route = null;
  wisp.stunnedUntil = game.now + 3.2; // the wisp recoils, so it cannot camp the checkpoint
  burstParticles(game.checkpoint.x, game.checkpoint.y, '#c084fc', 26, 120);
  audio.playWispHit();
  say('A Gloom Wisp! −10 seconds, back to your checkpoint.', 3);
}

function completeLevel() {
  const timeBonus = Math.round(game.timeLeft) * 10;
  const efficiencyBonus = Math.max(0, Math.round((game.par * 1.7 - game.steps) * 5));
  const gained = 500 + timeBonus + efficiencyBonus;
  game.score += gained;
  const stars = game.steps <= game.par * 1.35 && game.wispHits === 0 ? 3
    : game.steps <= game.par * 1.95 ? 2 : 1;
  game.totalStars += stars;
  game.totalSteps += game.steps;
  game.levelStats = {
    stars, gained, steps: game.steps, par: game.par,
    timeLeft: game.timeLeft, wispHits: game.wispHits,
  };
  game.state = 'levelComplete';
  burstParticles(game.exit.x, game.exit.y, '#7dff9a', 46, 160);
  burstParticles(game.exit.x, game.exit.y, '#ffd977', 30, 110);
  audio.playLevelFanfare();
}

function updateKeeper(dt, input) {
  const player = game.player;
  const manual = input.moveVector();
  let vx = 0;
  let vy = 0;
  if (manual.moving) {
    game.route = null; // taking the reins cancels click-to-walk
    vx = manual.x;
    vy = manual.y;
  } else if (game.route && game.route.length > 1) {
    const waypoint = game.route[1];
    const dx = waypoint.x - player.x;
    const dy = waypoint.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.08) {
      game.route.shift();
      if (game.route.length <= 1) game.route = null;
    } else {
      vx = dx / dist;
      vy = dy / dist;
    }
  }
  player.moving = vx !== 0 || vy !== 0;
  if (!player.moving) {
    game.stamina = Math.min(1, game.stamina + dt * 0.32);
    return;
  }
  if (vx !== 0) player.facingX = Math.sign(vx);
  const onThorns = game.thorns.has(cellKey(Math.round(player.x), Math.round(player.y)));
  let speed = KEEPER_SPEED * (onThorns ? 0.52 : 1);
  const wantsDash = input.dashing && game.stamina > 0.02;
  if (wantsDash) {
    speed *= 1.78;
    game.stamina = Math.max(0, game.stamina - dt * 0.42);
    if (Math.random() < dt * 14) burstParticles(player.x, player.y, '#ffb85c', 1, 30);
  } else {
    game.stamina = Math.min(1, game.stamina + dt * 0.3);
  }
  if (onThorns && game.now > game.thornHintAt) {
    game.thornHintAt = game.now + 2.4;
    audio.playThornSnag();
    say('Thorns snag your cloak — slow going.', 1.6);
  }
  player.x += vx * speed * dt;
  player.y += vy * speed * dt;
  collideWithWalls(player);
  player.walkPhase += dt * speed * 2.6;
  if (game.now > game.footstepAt) {
    game.footstepAt = game.now + (wantsDash ? 0.19 : 0.31);
    audio.playFootstep();
  }
  const cellX = Math.round(player.x);
  const cellY = Math.round(player.y);
  if (cellX !== player.cellX || cellY !== player.cellY) {
    player.cellX = cellX;
    player.cellY = cellY;
    game.steps += 1;
    game.trail.push({ x: cellX, y: cellY });
    if (game.trail.length > 900) game.trail.shift();
  }
  revealAround(player.x, player.y, 2.7);
}

function updateWisps(dt) {
  const playerCell = { x: Math.round(game.player.x), y: Math.round(game.player.y) };
  const huntField = distanceField(game.maze, playerCell.x, playerCell.y);
  for (const wisp of game.wisps) {
    if (game.now < wisp.stunnedUntil) continue;
    if (!wisp.target || Math.hypot(wisp.target.x - wisp.x, wisp.target.y - wisp.y) < 0.06) {
      const cx = Math.round(wisp.x);
      const cy = Math.round(wisp.y);
      wisp.x = cx;
      wisp.y = cy;
      const neighbours = openNeighbours(game.maze, cx, cy);
      const huntDistance = huntField.get(cellKey(cx, cy)) ?? Infinity;
      let choice = null;
      if (huntDistance <= 7) {
        // Hunt: step to whichever neighbour brings the keeper closer.
        choice = neighbours.reduce((best, n) => {
          const d = huntField.get(cellKey(n.x, n.y)) ?? Infinity;
          return !best || d < best.d ? { ...n, d } : best;
        }, null);
      } else {
        // Patrol: wander, preferring not to double back.
        const fresh = neighbours.filter((n) => !wisp.lastCell || n.x !== wisp.lastCell.x || n.y !== wisp.lastCell.y);
        const pool = fresh.length > 0 ? fresh : neighbours;
        choice = pool[Math.floor(Math.random() * pool.length)];
      }
      wisp.lastCell = { x: cx, y: cy };
      wisp.target = choice ? { x: choice.x, y: choice.y } : null;
    }
    if (wisp.target) {
      const hunting = (huntField.get(cellKey(Math.round(wisp.x), Math.round(wisp.y))) ?? Infinity) <= 7;
      const speed = hunting ? 2.55 + game.level * 0.14 : 1.55;
      const dx = wisp.target.x - wisp.x;
      const dy = wisp.target.y - wisp.y;
      const dist = Math.hypot(dx, dy) || 1;
      const step = Math.min(dist, speed * dt);
      wisp.x += (dx / dist) * step;
      wisp.y += (dy / dist) * step;
    }
    if (game.now >= game.player.invulnerableUntil
      && Math.hypot(wisp.x - game.player.x, wisp.y - game.player.y) < 0.52) {
      wispTouch(wisp);
    }
  }
}

function updatePickupsAndGate() {
  for (const seed of game.seeds) {
    if (!seed.taken && Math.hypot(seed.x - game.player.x, seed.y - game.player.y) < 0.5) {
      collectSeed(seed);
    }
  }
  const atGate = Math.hypot(game.exit.x - game.player.x, game.exit.y - game.player.y) < 0.5;
  if (atGate && game.gateOpen) {
    completeLevel();
  } else if (atGate && !game.gateOpen && game.now > game.lockedHintAt) {
    game.lockedHintAt = game.now + 3;
    say(`The gate is locked — ${3 - game.seedsHeld} Moon Seed${3 - game.seedsHeld === 1 ? '' : 's'} still out in the dark.`);
  }
}

function updateParticles(dt) {
  game.particles = game.particles.filter((p) => game.now - p.born < p.life);
  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 130 * dt;
    p.vx *= 0.985;
  }
}

function advanceFromLevelComplete() {
  audio.playUiClick();
  if (game.level >= 5 && !game.endless) {
    game.state = 'victory';
    return;
  }
  startLevelRun(game.level + 1);
  game.state = 'playing';
  say(`Garden ${game.level}: ${game.maze.cols}×${game.maze.rows}, par ${game.par} steps. Gather 3 Moon Seeds!`, 3.4);
}

function retryLevel() {
  game.score = game.scoreAtLevelStart;
  startLevelRun(game.level);
  game.state = 'playing';
  say(`Garden ${game.level} again — par ${game.par} steps. The map starts dark.`, 3);
}

function handleAction(action) {
  audio.ensureStarted();
  if (action === 'mute') {
    game.muted = audio.toggleMute();
    return;
  }
  if (action === 'flare') spendFlare();
  if (action === 'routeGuide') {
    game.showRouteGuide = !game.showRouteGuide;
    say(game.showRouteGuide ? 'Route guide shown.' : 'Route guide hidden — trust your memory and the map.', 2);
  }
  if (action === 'pause') {
    if (game.state === 'playing') game.state = 'paused';
    else if (game.state === 'paused') game.state = 'playing';
  }
  if (action === 'confirm') {
    if (game.state === 'title') beginRun();
    else if (game.state === 'levelComplete') advanceFromLevelComplete();
    else if (game.state === 'gameOver') retryLevel();
    else if (game.state === 'victory') beginEndless();
  }
  if (action === 'retry' && (game.state === 'gameOver' || game.state === 'playing')) retryLevel();
}

function beginRun() {
  audio.ensureStarted();
  audio.playUiClick();
  game.score = 0;
  game.totalStars = 0;
  game.totalSteps = 0;
  game.endless = false;
  startLevelRun(startLevel);
  game.state = 'playing';
  say(`Garden ${game.level}: gather 3 Moon Seeds, then reach the EXIT. Click a cell to pathfind!`, 4);
}

function beginEndless() {
  audio.playUiClick();
  game.endless = true;
  startLevelRun(6);
  game.state = 'playing';
  say('Endless gardens: bigger, darker, score attack. How deep can you go?', 3.6);
}

function handleCanvasClick(px, py) {
  audio.ensureStarted();
  if (game.state === 'title') return beginRun();
  if (game.state === 'paused') {
    game.state = 'playing';
    return;
  }
  if (game.state === 'levelComplete') return advanceFromLevelComplete();
  if (game.state === 'gameOver') return retryLevel();
  if (game.state === 'victory') return beginEndless();
  if (game.state !== 'playing') return;
  const geo = mazeGeometry(game.maze);
  const cell = canvasPointToCell(geo, game.maze, px, py);
  if (cell) setRouteTo(cell);
}

const input = new GardenInput(canvas, handleAction, handleCanvasClick);
startLevelRun(startLevel);
game.state = 'title';

let lastTimestamp = performance.now();
function frame(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  if (game.state !== 'paused') {
    game.now += dt;
    updateParticles(dt);
    if (game.state === 'playing') {
      game.timeLeft -= dt;
      updateKeeper(dt, input);
      if (game.state === 'playing') updateWisps(dt);
      if (game.state === 'playing') updatePickupsAndGate();
      if (game.state === 'playing' && game.timeLeft <= 0) {
        game.timeLeft = 0;
        game.state = 'gameOver';
        audio.playGameOver();
      }
    }
  }
  drawBackdrop(ctx, game);
  drawTopHud(ctx, game);
  drawMazeScene(ctx, game);
  drawSidePanel(ctx, game);
  if (game.state === 'title') drawTitleScreen(ctx, game);
  if (game.state === 'paused') drawPauseScreen(ctx);
  if (game.state === 'levelComplete') drawLevelComplete(ctx, game);
  if (game.state === 'gameOver') drawGameOver(ctx, game);
  if (game.state === 'victory') drawVictory(ctx, game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A read-only snapshot for automated play-testing and accessibility tooling:
// it reports state, it cannot change it. All play still goes through the
// keyboard and mouse above.
window.emberwick = {
  snapshot() {
    const geo = mazeGeometry(game.maze);
    return {
      state: game.state,
      level: game.level,
      score: game.score,
      steps: game.steps,
      par: game.par,
      timeLeft: game.timeLeft,
      seedsHeld: game.seedsHeld,
      gateOpen: game.gateOpen,
      flares: game.flares,
      explored: game.explored.size,
      cells: game.maze.cols * game.maze.rows,
      player: { x: game.player.x, y: game.player.y },
      exit: { ...game.exit },
      seeds: game.seeds.map((s) => ({ x: s.x, y: s.y, taken: s.taken })),
      wisps: game.wisps.map((w) => ({ x: w.x, y: w.y, stunned: game.now < w.stunnedUntil })),
      geometry: geo,
      cols: game.maze.cols,
      rows: game.maze.rows,
    };
  },
};
