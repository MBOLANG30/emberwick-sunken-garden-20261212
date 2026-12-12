// Canvas rendering for Emberwick: The Sunken Garden.
// One 1280x720 stage: a timed HUD strip on top, the lantern-lit maze on the
// left, and a side panel whose minimap fills in as the keeper explores.
// Palette: deep teal night, mossy stone walls, pale sand paths, amber
// lantern light — and an exit gate in bright green-gold, the most findable
// thing on screen, exactly as a way out should be.

export const STAGE = { width: 1280, height: 720 };
export const MAZE_RECT = { x: 28, y: 106, width: 842, height: 586 };
export const PANEL_RECT = { x: 890, y: 106, width: 362, height: 586 };

const INK = '#e8f3ec';
const DIM = '#9fc4b8';
const AMBER = '#ffb85c';
const GOLD = '#ffd977';
const EXIT_GREEN = '#7dff9a';

export function mazeGeometry(maze) {
  const cell = Math.min(MAZE_RECT.width / maze.cols, MAZE_RECT.height / maze.rows);
  const width = cell * maze.cols;
  const height = cell * maze.rows;
  return {
    cell,
    originX: MAZE_RECT.x + (MAZE_RECT.width - width) / 2,
    originY: MAZE_RECT.y + (MAZE_RECT.height - height) / 2,
    width,
    height,
  };
}

export function cellCenter(geo, cx, cy) {
  return { x: geo.originX + (cx + 0.5) * geo.cell, y: geo.originY + (cy + 0.5) * geo.cell };
}

export function canvasPointToCell(geo, maze, px, py) {
  const cx = Math.floor((px - geo.originX) / geo.cell);
  const cy = Math.floor((py - geo.originY) / geo.cell);
  if (cx < 0 || cy < 0 || cx >= maze.cols || cy >= maze.rows) return null;
  return { x: cx, y: cy };
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panelBox(ctx, x, y, w, h, fill = 'rgba(10,32,42,0.88)') {
  roundedRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,184,92,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, value, x, y, { size = 16, color = INK, align = 'left', weight = '600', font = 'Georgia, serif' } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

export function formatClock(seconds) {
  const safe = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

// Deterministic per-cell speckle so floors have texture without flicker.
function speckle(seed) {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function drawBackdrop(ctx, game) {
  const gradient = ctx.createLinearGradient(0, 0, 0, STAGE.height);
  gradient.addColorStop(0, '#0d2b38');
  gradient.addColorStop(0.6, '#08202c');
  gradient.addColorStop(1, '#05141d');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  // Drifting fireflies over the whole garden.
  for (const fly of game.fireflies) {
    const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(game.now * fly.speed + fly.phase));
    ctx.globalAlpha = twinkle * 0.8;
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(fly.x + Math.sin(game.now * 0.4 + fly.phase) * 14, fly.y + Math.cos(game.now * 0.3 + fly.phase) * 10, fly.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawTopHud(ctx, game) {
  panelBox(ctx, 28, 18, 1224, 72);
  text(ctx, 'EMBERWICK', 48, 42, { size: 24, color: GOLD, weight: '700' });
  text(ctx, 'the sunken garden', 48, 68, { size: 13, color: DIM, weight: '400' });

  const stat = (label, value, x, color = INK, size = 30) => {
    text(ctx, label, x, 36, { size: 12, color: DIM, align: 'center', weight: '700' });
    text(ctx, value, x, 64, { size, color, align: 'center', weight: '700' });
  };
  stat('LEVEL', `${game.level}${game.endless ? ' ∞' : ' / 5'}`, 330);
  const urgent = game.timeLeft <= 15 && game.state === 'playing';
  stat('TIME LEFT', formatClock(game.timeLeft), 500, urgent ? '#ff7d6b' : INK, 36);
  stat('STEPS', String(game.steps), 660);
  stat('PAR', String(game.par), 760, DIM);
  stat('SCORE', String(game.score), 880, GOLD);
  // Moon Seeds as three glowing orbs, filled as they are gathered.
  text(ctx, 'MOON SEEDS', 1035, 36, { size: 12, color: DIM, align: 'center', weight: '700' });
  for (let i = 0; i < 3; i++) {
    const cx = 995 + i * 42;
    const held = i < game.seedsHeld;
    if (held) {
      const glow = ctx.createRadialGradient(cx, 64, 2, cx, 64, 22);
      glow.addColorStop(0, 'rgba(255,233,168,0.95)');
      glow.addColorStop(1, 'rgba(255,233,168,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(cx, 64, 22, 0, Math.PI * 2); ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(cx, 64, 11, 0, Math.PI * 2);
    ctx.fillStyle = held ? '#ffe9a8' : 'rgba(159,196,184,0.25)';
    ctx.fill();
    ctx.strokeStyle = held ? GOLD : 'rgba(159,196,184,0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  stat('FLARES', '✦'.repeat(Math.max(0, game.flares)) || '—', 1175, AMBER, 24);
}

function drawFloorAndFog(ctx, game, geo) {
  const { maze } = game;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const px = geo.originX + x * geo.cell;
      const py = geo.originY + y * geo.cell;
      const explored = game.explored.has(`${x},${y}`);
      const checker = (x + y) % 2 === 0;
      ctx.fillStyle = explored
        ? (checker ? '#cdbb96' : '#c2ad85')
        : (checker ? '#274b57' : '#22434f');
      ctx.fillRect(px, py, geo.cell + 0.5, geo.cell + 0.5);
      if (explored) {
        const rand = speckle(x * 131 + y * 977 + game.level * 17);
        ctx.fillStyle = 'rgba(120,96,60,0.35)';
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.arc(px + rand() * geo.cell, py + rand() * geo.cell, 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
}

function drawThorns(ctx, game, geo) {
  ctx.strokeStyle = '#4a2b4d';
  ctx.lineWidth = Math.max(2, geo.cell * 0.07);
  ctx.lineCap = 'round';
  for (const key of game.thorns) {
    const [x, y] = key.split(',').map(Number);
    if (!game.explored.has(key)) continue;
    const c = cellCenter(geo, x, y);
    const r = geo.cell * 0.34;
    const rand = speckle(x * 57 + y * 311);
    for (let i = 0; i < 5; i++) {
      const angle = rand() * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(c.x - Math.cos(angle) * r, c.y - Math.sin(angle) * r * 0.6);
      ctx.quadraticCurveTo(c.x, c.y - r * 0.5, c.x + Math.cos(angle) * r, c.y + Math.sin(angle) * r * 0.6);
      ctx.stroke();
    }
    ctx.fillStyle = '#b06ab0';
    ctx.beginPath(); ctx.arc(c.x, c.y, 2.6, 0, Math.PI * 2); ctx.fill();
  }
}

function drawWalls(ctx, game, geo) {
  const { maze } = game;
  const thickness = Math.max(5, geo.cell * 0.2);
  ctx.lineCap = 'round';
  const segments = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const cell = maze.cells[y][x];
      const px = geo.originX + x * geo.cell;
      const py = geo.originY + y * geo.cell;
      if (cell.walls.n) segments.push([px, py, px + geo.cell, py]);
      if (cell.walls.w) segments.push([px, py, px, py + geo.cell]);
      if (y === maze.rows - 1 && cell.walls.s) segments.push([px, py + geo.cell, px + geo.cell, py + geo.cell]);
      if (x === maze.cols - 1 && cell.walls.e) segments.push([px + geo.cell, py, px + geo.cell, py + geo.cell]);
    }
  }
  // Stone body, then a mossy lit edge on top: walls read instantly.
  for (const [pass, style, width, dy] of [
    [0, '#173d3a', thickness + 3, 2],
    [1, '#2e6b5e', thickness, 0],
    [2, '#57a37c', Math.max(2, thickness * 0.38), -thickness * 0.22],
  ]) {
    void pass;
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of segments) {
      ctx.moveTo(x1, y1 + dy);
      ctx.lineTo(x2, y2 + dy);
    }
    ctx.stroke();
  }
}

function drawRoute(ctx, game, geo) {
  if (!game.showRouteGuide || !game.route || game.route.length < 2) return;
  ctx.fillStyle = 'rgba(255,184,92,0.9)';
  game.route.forEach((cell, index) => {
    if (index === 0) return;
    const c = cellCenter(geo, cell.x, cell.y);
    const pulse = 3 + Math.sin(game.now * 6 - index * 0.7) * 1.2;
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.max(2, pulse), 0, Math.PI * 2);
    ctx.fill();
  });
  const target = game.route[game.route.length - 1];
  const c = cellCenter(geo, target.x, target.y);
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(c.x, c.y, geo.cell * 0.36 + Math.sin(game.now * 5) * 2, 0, Math.PI * 2);
  ctx.stroke();
}

function drawMoonSeeds(ctx, game, geo) {
  for (const seed of game.seeds) {
    if (seed.taken) continue;
    const c = cellCenter(geo, seed.x, seed.y);
    const bob = Math.sin(game.now * 2.6 + seed.x + seed.y) * geo.cell * 0.06;
    const glow = ctx.createRadialGradient(c.x, c.y + bob, 2, c.x, c.y + bob, geo.cell * 0.85);
    glow.addColorStop(0, 'rgba(255,240,190,0.95)');
    glow.addColorStop(0.45, 'rgba(255,205,110,0.4)');
    glow.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(c.x, c.y + bob, geo.cell * 0.85, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.arc(c.x, c.y + bob, geo.cell * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3c4';
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Crescent notch, so a seed reads as a little moon, not a coin.
    ctx.beginPath();
    ctx.arc(c.x + geo.cell * 0.09, c.y + bob - geo.cell * 0.05, geo.cell * 0.15, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(219,170,80,0.85)';
    ctx.fill();
  }
}

function drawExitGate(ctx, game, geo) {
  const c = cellCenter(geo, game.exit.x, game.exit.y);
  const open = game.gateOpen;
  const pulse = 0.75 + 0.25 * Math.sin(game.now * 3.2);
  const glowRadius = geo.cell * (open ? 2.1 : 1.35) * pulse;
  const glow = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, glowRadius);
  glow.addColorStop(0, open ? 'rgba(160,255,180,0.95)' : 'rgba(125,255,154,0.55)');
  glow.addColorStop(0.5, 'rgba(90,230,140,0.28)');
  glow.addColorStop(1, 'rgba(90,230,140,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(c.x, c.y, glowRadius, 0, Math.PI * 2); ctx.fill();

  const w = geo.cell * 0.78;
  const h = geo.cell * 0.92;
  // Stone arch with a bright doorway; bars across it while seeds are missing.
  roundedRect(ctx, c.x - w / 2, c.y - h / 2, w, h, w * 0.42);
  ctx.fillStyle = open ? '#baffd0' : '#3f7d5c';
  ctx.fill();
  ctx.strokeStyle = open ? '#eaffef' : EXIT_GREEN;
  ctx.lineWidth = 3;
  ctx.stroke();
  if (!open) {
    ctx.strokeStyle = '#173d2c';
    ctx.lineWidth = Math.max(3, geo.cell * 0.09);
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(c.x + i * w * 0.26, c.y - h / 2 + 4);
      ctx.lineTo(c.x + i * w * 0.26, c.y + h / 2 - 4);
      ctx.stroke();
    }
    text(ctx, '🔒', c.x, c.y, { size: Math.max(13, geo.cell * 0.42), align: 'center' });
  } else {
    text(ctx, '✦', c.x, c.y, { size: Math.max(16, geo.cell * 0.55), color: '#0d5c33', align: 'center', weight: '700' });
  }
  // The word EXIT on a hanging sign: findable even in a thumbnail.
  const signW = Math.max(52, geo.cell * 1.5);
  roundedRect(ctx, c.x - signW / 2, c.y - h / 2 - 26, signW, 22, 7);
  ctx.fillStyle = open ? '#1d8a4c' : '#14532d';
  ctx.fill();
  ctx.strokeStyle = EXIT_GREEN;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, open ? 'EXIT OPEN' : 'EXIT', c.x, c.y - h / 2 - 15, {
    size: open ? 12 : 14, color: '#eaffef', align: 'center', weight: '700',
  });
}

function drawWisps(ctx, game, geo) {
  for (const wisp of game.wisps) {
    const px = geo.originX + (wisp.x + 0.5) * geo.cell;
    const py = geo.originY + (wisp.y + 0.5) * geo.cell + Math.sin(game.now * 3 + wisp.phase) * 3;
    const stunned = game.now < wisp.stunnedUntil;
    const glow = ctx.createRadialGradient(px, py, 2, px, py, geo.cell * 0.8);
    glow.addColorStop(0, stunned ? 'rgba(200,200,220,0.7)' : 'rgba(190,120,255,0.75)');
    glow.addColorStop(1, 'rgba(140,80,220,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(px, py, geo.cell * 0.8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.arc(px, py, geo.cell * 0.27, 0, Math.PI * 2);
    ctx.fillStyle = stunned ? '#8d93a8' : '#6d3bbf';
    ctx.fill();
    // Flickering tail.
    ctx.beginPath();
    ctx.moveTo(px - geo.cell * 0.2, py + geo.cell * 0.18);
    ctx.quadraticCurveTo(px, py + geo.cell * (0.5 + 0.12 * Math.sin(game.now * 9 + wisp.phase)), px + geo.cell * 0.2, py + geo.cell * 0.18);
    ctx.fill();
    // Eyes: angry slits while hunting, dizzy crosses while stunned.
    ctx.strokeStyle = '#ffe9ff';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const ex = px + side * geo.cell * 0.11;
      ctx.beginPath();
      if (stunned) {
        ctx.moveTo(ex - 3, py - 4); ctx.lineTo(ex + 3, py + 2);
        ctx.moveTo(ex + 3, py - 4); ctx.lineTo(ex - 3, py + 2);
      } else {
        ctx.moveTo(ex - 3.5, py - 3 - side * 1.5);
        ctx.lineTo(ex + 3.5, py + 1 + side * 1.5);
      }
      ctx.stroke();
    }
  }
}

function drawKeeper(ctx, game, geo) {
  const p = game.player;
  const px = geo.originX + (p.x + 0.5) * geo.cell;
  const py = geo.originY + (p.y + 0.5) * geo.cell;
  const blink = game.now < p.invulnerableUntil && Math.floor(game.now * 10) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  // Soft shadow.
  ctx.fillStyle = 'rgba(10,20,16,0.35)';
  ctx.beginPath();
  ctx.ellipse(px, py + geo.cell * 0.34, geo.cell * 0.3, geo.cell * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * geo.cell * 0.07 : Math.sin(game.now * 2) * 1.2;
  const bodyY = py - bob;
  // Cloak.
  ctx.beginPath();
  ctx.moveTo(px, bodyY - geo.cell * 0.42);
  ctx.quadraticCurveTo(px + geo.cell * 0.34, bodyY - geo.cell * 0.1, px + geo.cell * 0.3, bodyY + geo.cell * 0.36);
  ctx.quadraticCurveTo(px, bodyY + geo.cell * 0.46, px - geo.cell * 0.3, bodyY + geo.cell * 0.36);
  ctx.quadraticCurveTo(px - geo.cell * 0.34, bodyY - geo.cell * 0.1, px, bodyY - geo.cell * 0.42);
  ctx.fillStyle = '#b3542e';
  ctx.fill();
  ctx.strokeStyle = '#7c3418';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Hood and face, turned toward travel.
  ctx.beginPath();
  ctx.arc(px, bodyY - geo.cell * 0.26, geo.cell * 0.24, 0, Math.PI * 2);
  ctx.fillStyle = '#8f3f1f';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(px + p.facingX * 3, bodyY - geo.cell * 0.24, geo.cell * 0.155, 0, Math.PI * 2);
  ctx.fillStyle = '#f2c99a';
  ctx.fill();
  ctx.fillStyle = '#2b1a10';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(px + p.facingX * 3 + side * geo.cell * 0.06, bodyY - geo.cell * 0.26, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
  // Swinging lantern on the keeper's right hand.
  const swing = Math.sin(p.walkPhase * 0.9) * (p.moving ? 0.5 : 0.14);
  const handX = px + geo.cell * 0.34;
  const handY = bodyY + geo.cell * 0.05;
  const lampX = handX + Math.sin(swing) * geo.cell * 0.3;
  const lampY = handY + Math.cos(swing) * geo.cell * 0.3;
  ctx.strokeStyle = '#5b3a1e';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(handX, handY); ctx.lineTo(lampX, lampY - 6); ctx.stroke();
  const lampGlow = ctx.createRadialGradient(lampX, lampY, 1, lampX, lampY, geo.cell * 0.75);
  lampGlow.addColorStop(0, 'rgba(255,220,150,0.95)');
  lampGlow.addColorStop(1, 'rgba(255,180,90,0)');
  ctx.fillStyle = lampGlow;
  ctx.beginPath(); ctx.arc(lampX, lampY, geo.cell * 0.75, 0, Math.PI * 2); ctx.fill();
  roundedRect(ctx, lampX - 6, lampY - 8, 12, 16, 3);
  ctx.fillStyle = '#ffd977';
  ctx.fill();
  ctx.strokeStyle = '#8a5a1d';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();
}

function drawLanternLight(ctx, game, geo) {
  const p = game.player;
  const px = geo.originX + (p.x + 0.5) * geo.cell;
  const py = geo.originY + (p.y + 0.5) * geo.cell;
  const flaring = game.now < game.flareUntil;
  const radius = geo.cell * (flaring ? 7.5 : 4.4);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const light = ctx.createRadialGradient(px, py, 4, px, py, radius);
  light.addColorStop(0, flaring ? 'rgba(255,230,170,0.55)' : 'rgba(255,205,130,0.34)');
  light.addColorStop(0.55, 'rgba(255,180,100,0.13)');
  light.addColorStop(1, 'rgba(255,180,100,0)');
  ctx.fillStyle = light;
  ctx.beginPath(); ctx.arc(px, py, radius, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (flaring) {
    const progress = 1 - (game.flareUntil - game.now) / 1.1;
    ctx.strokeStyle = `rgba(255,233,168,${0.75 * (1 - progress)})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(px, py, geo.cell * (1 + progress * 6.5), 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawParticles(ctx, game) {
  for (const particle of game.particles) {
    const life = 1 - (game.now - particle.born) / particle.life;
    if (life <= 0) continue;
    ctx.globalAlpha = Math.max(0, life);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size * life + 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawMazeScene(ctx, game) {
  const geo = mazeGeometry(game.maze);
  panelBox(ctx, MAZE_RECT.x - 10, MAZE_RECT.y - 10, MAZE_RECT.width + 20, MAZE_RECT.height + 20, 'rgba(7,26,34,0.92)');
  ctx.save();
  roundedRect(ctx, geo.originX - 6, geo.originY - 6, geo.width + 12, geo.height + 12, 10);
  ctx.clip();
  drawFloorAndFog(ctx, game, geo);
  drawThorns(ctx, game, geo);
  drawRoute(ctx, game, geo);
  drawWalls(ctx, game, geo);
  drawExitGate(ctx, game, geo);
  drawMoonSeeds(ctx, game, geo);
  drawWisps(ctx, game, geo);
  drawKeeper(ctx, game, geo);
  drawLanternLight(ctx, game, geo);
  drawParticles(ctx, game);
  ctx.restore();
  if (game.message && game.now < game.messageUntil) {
    const w = Math.min(760, 30 + game.message.length * 10.5);
    panelBox(ctx, MAZE_RECT.x + (MAZE_RECT.width - w) / 2, MAZE_RECT.y + 14, w, 44, 'rgba(8,30,38,0.92)');
    text(ctx, game.message, MAZE_RECT.x + MAZE_RECT.width / 2, MAZE_RECT.y + 37, {
      size: 19, color: GOLD, align: 'center', weight: '700',
    });
  }
  return geo;
}

// The minimap: dark where the keeper has never been, pale sand where the
// lantern has passed, with the breadcrumb trail, seeds, gate and keeper.
export function drawMinimap(ctx, game) {
  const { maze } = game;
  const boxX = PANEL_RECT.x + 17;
  const boxY = PANEL_RECT.y + 40;
  const boxW = PANEL_RECT.width - 34;
  const boxH = 222;
  text(ctx, 'GARDEN MAP — fills as you explore', PANEL_RECT.x + PANEL_RECT.width / 2, PANEL_RECT.y + 24, {
    size: 14, color: GOLD, align: 'center', weight: '700',
  });
  roundedRect(ctx, boxX, boxY, boxW, boxH, 10);
  ctx.fillStyle = '#06161f';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,184,92,0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const cell = Math.min(boxW / maze.cols, boxH / maze.rows);
  const originX = boxX + (boxW - cell * maze.cols) / 2;
  const originY = boxY + (boxH - cell * maze.rows) / 2;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const explored = game.explored.has(`${x},${y}`);
      ctx.fillStyle = explored ? ((x + y) % 2 ? '#cdbb96' : '#bfa87f') : '#122e3a';
      ctx.fillRect(originX + x * cell, originY + y * cell, cell - 0.6, cell - 0.6);
    }
  }
  // Breadcrumb trail of everywhere the keeper has walked this level.
  ctx.fillStyle = 'rgba(255,140,60,0.85)';
  for (const step of game.trail) {
    ctx.beginPath();
    ctx.arc(originX + (step.x + 0.5) * cell, originY + (step.y + 0.5) * cell, Math.max(1.6, cell * 0.16), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const seed of game.seeds) {
    if (seed.taken || !game.explored.has(`${seed.x},${seed.y}`)) continue;
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(originX + (seed.x + 0.5) * cell, originY + (seed.y + 0.5) * cell, Math.max(3, cell * 0.3), 0, Math.PI * 2);
    ctx.fill();
  }
  const exitKnown = game.explored.has(`${game.exit.x},${game.exit.y}`) || game.gateOpen;
  if (exitKnown) {
    const ex = originX + (game.exit.x + 0.5) * cell;
    const ey = originY + (game.exit.y + 0.5) * cell;
    ctx.fillStyle = EXIT_GREEN;
    ctx.strokeStyle = '#eaffef';
    ctx.lineWidth = 1.6;
    roundedRect(ctx, ex - cell * 0.42, ey - cell * 0.42, cell * 0.84, cell * 0.84, 3);
    ctx.fill();
    ctx.stroke();
    text(ctx, 'EXIT', ex, ey - cell * 0.75, { size: 11, color: EXIT_GREEN, align: 'center', weight: '700' });
  }
  for (const wisp of game.wisps) {
    if (!game.explored.has(`${Math.round(wisp.x)},${Math.round(wisp.y)}`)) continue;
    ctx.fillStyle = '#c084fc';
    ctx.beginPath();
    ctx.arc(originX + (wisp.x + 0.5) * cell, originY + (wisp.y + 0.5) * cell, Math.max(2.6, cell * 0.26), 0, Math.PI * 2);
    ctx.fill();
  }
  const px = originX + (game.player.x + 0.5) * cell;
  const py = originY + (game.player.y + 0.5) * cell;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(px, py, Math.max(5, cell * 0.45), 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ff8c3c';
  ctx.beginPath(); ctx.arc(px, py, Math.max(3.4, cell * 0.3), 0, Math.PI * 2); ctx.fill();
  const exploredShare = Math.round((game.explored.size / (maze.cols * maze.rows)) * 100);
  roundedRect(ctx, boxX + boxW - 118, boxY + boxH - 26, 112, 20, 6);
  ctx.fillStyle = 'rgba(6,22,31,0.85)';
  ctx.fill();
  text(ctx, `explored ${exploredShare}%`, boxX + boxW - 62, boxY + boxH - 15, {
    size: 12, color: GOLD, align: 'center', weight: '700',
  });
}

export function drawSidePanel(ctx, game) {
  panelBox(ctx, PANEL_RECT.x, PANEL_RECT.y, PANEL_RECT.width, PANEL_RECT.height);
  drawMinimap(ctx, game);
  const x = PANEL_RECT.x + 22;
  let y = PANEL_RECT.y + 280;
  text(ctx, 'OBJECTIVE', x, y, { size: 14, color: GOLD, weight: '700' });
  y += 28;
  const objective = game.gateOpen
    ? 'The gate is open — reach the EXIT!'
    : `Gather ${3 - game.seedsHeld} more Moon Seed${3 - game.seedsHeld === 1 ? '' : 's'} to open the gate.`;
  text(ctx, objective, x, y, { size: 16.5, color: INK, weight: '600' });
  y += 32;
  // Dash stamina bar.
  text(ctx, 'DASH', x, y, { size: 12, color: DIM, weight: '700' });
  roundedRect(ctx, x + 58, y - 8, 200, 15, 7);
  ctx.fillStyle = 'rgba(159,196,184,0.22)';
  ctx.fill();
  roundedRect(ctx, x + 58, y - 8, 200 * Math.max(0, Math.min(1, game.stamina)), 15, 7);
  ctx.fillStyle = game.stamina > 0.25 ? '#57c7a3' : '#ff7d6b';
  ctx.fill();
  text(ctx, 'SHIFT', x + 270, y, { size: 12, color: DIM, weight: '700' });
  y += 36;
  const legend = [
    ['#ffe9a8', 'Moon Seed — 3 open the gate, +1 flare'],
    ['#7dff9a', 'Exit gate — locked until seeds are held'],
    ['#c084fc', 'Gloom Wisp — touch costs 10 seconds'],
    ['#b06ab0', 'Thorn patch — slows your steps'],
    ['#ffb85c', 'Dotted route — click-to-walk path (H hides it)'],
  ];
  text(ctx, 'LEGEND', x, y, { size: 14, color: GOLD, weight: '700' });
  y += 24;
  for (const [color, label] of legend) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x + 8, y, 6, 0, Math.PI * 2); ctx.fill();
    text(ctx, label, x + 26, y, { size: 14, color: INK, weight: '400' });
    y += 22;
  }
  y += 4;
  text(ctx, 'CONTROLS', x, y, { size: 14, color: GOLD, weight: '700' });
  y += 22;
  const controls = [
    'WASD / arrows — walk      Click a cell — pathfind there',
    'SPACE — lantern flare (stuns wisps, lights the map)',
    'SHIFT — dash          P — pause          M — mute',
  ];
  for (const line of controls) {
    text(ctx, line, x, y, { size: 13, color: DIM, weight: '400' });
    y += 21;
  }
  if (game.muted) text(ctx, 'sound off (M)', PANEL_RECT.x + PANEL_RECT.width - 22, PANEL_RECT.y + PANEL_RECT.height - 18, { size: 12, color: DIM, align: 'right' });
}

function dimStage(ctx, alpha = 0.62) {
  ctx.fillStyle = `rgba(3,12,18,${alpha})`;
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
}

export function drawTitleScreen(ctx, game) {
  dimStage(ctx, 0.45);
  const cx = STAGE.width / 2;
  panelBox(ctx, cx - 430, 92, 860, 536, 'rgba(8,30,40,0.94)');
  text(ctx, '✦  EMBERWICK  ✦', cx, 168, { size: 64, color: GOLD, align: 'center', weight: '700' });
  text(ctx, 'T H E   S U N K E N   G A R D E N', cx, 216, { size: 21, color: DIM, align: 'center', weight: '700' });
  const lines = [
    'You are the lantern keeper of a garden that sank beneath the night.',
    'Gather 3 Moon Seeds in each maze to unlock the glowing EXIT gate —',
    'before your lantern time runs out, and before the Gloom Wisps find you.',
  ];
  lines.forEach((line, i) => text(ctx, line, cx, 268 + i * 30, { size: 19, color: INK, align: 'center', weight: '400' }));
  const howTo = [
    'WASD / arrow keys — walk the mossy paths',
    'Click any cell — the keeper pathfinds there (dotted route)',
    'SPACE — lantern flare: lights the map, stuns wisps',
    'SHIFT — dash   ·   P — pause   ·   M — mute   ·   H — hide route guide',
    '5 gardens, each larger and darker. Beat par steps for 3 stars.',
  ];
  howTo.forEach((line, i) => text(ctx, line, cx, 392 + i * 30, { size: 17, color: DIM, align: 'center', weight: '400' }));
  const pulse = 0.85 + 0.15 * Math.sin(game.now * 4);
  roundedRect(ctx, cx - 170, 548, 340, 58, 16);
  ctx.fillStyle = `rgba(255,164,60,${pulse})`;
  ctx.fill();
  ctx.strokeStyle = '#ffe9a8';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, '▶  START THE RUN', cx, 578, { size: 24, color: '#3a1e05', align: 'center', weight: '700' });
}

export function drawPauseScreen(ctx) {
  dimStage(ctx, 0.55);
  const cx = STAGE.width / 2;
  panelBox(ctx, cx - 250, 250, 500, 220, 'rgba(8,30,40,0.95)');
  text(ctx, 'PAUSED', cx, 315, { size: 44, color: GOLD, align: 'center', weight: '700' });
  text(ctx, 'The garden holds its breath.', cx, 362, { size: 18, color: DIM, align: 'center', weight: '400' });
  text(ctx, 'Press P or click to keep walking', cx, 408, { size: 17, color: INK, align: 'center' });
}

function drawStars(ctx, cx, y, stars) {
  for (let i = 0; i < 3; i++) {
    const x = cx + (i - 1) * 74;
    text(ctx, i < stars ? '★' : '☆', x, y, {
      size: 56, color: i < stars ? GOLD : 'rgba(159,196,184,0.45)', align: 'center', weight: '700',
    });
  }
}

export function drawLevelComplete(ctx, game) {
  dimStage(ctx, 0.5);
  const cx = STAGE.width / 2;
  const stats = game.levelStats;
  panelBox(ctx, cx - 330, 150, 660, 420, 'rgba(8,30,40,0.95)');
  text(ctx, `GARDEN ${game.level} CLEARED`, cx, 212, { size: 40, color: EXIT_GREEN, align: 'center', weight: '700' });
  drawStars(ctx, cx, 272, stats.stars);
  const rows = [
    ['Time remaining', formatClock(stats.timeLeft)],
    ['Steps walked', `${stats.steps}  (par ${stats.par})`],
    ['Wisp touches', String(stats.wispHits)],
    ['Garden score', `+${stats.gained}`],
    ['Total score', String(game.score)],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, cx - 210, 340 + i * 36, { size: 19, color: DIM });
    text(ctx, value, cx + 210, 340 + i * 36, { size: 21, color: INK, align: 'right', weight: '700' });
  });
  roundedRect(ctx, cx - 190, 512, 380, 46, 14);
  ctx.fillStyle = '#ffb85c';
  ctx.fill();
  text(ctx, game.level >= 5 ? '▶  SEE THE DAWN' : `▶  ENTER GARDEN ${game.level + 1}`, cx, 536, {
    size: 20, color: '#3a1e05', align: 'center', weight: '700',
  });
}

export function drawGameOver(ctx, game) {
  dimStage(ctx, 0.62);
  const cx = STAGE.width / 2;
  panelBox(ctx, cx - 330, 180, 660, 360, 'rgba(26,14,24,0.95)');
  text(ctx, 'THE LANTERN FADES', cx, 252, { size: 42, color: '#ff9d8a', align: 'center', weight: '700' });
  text(ctx, `Garden ${game.level} kept its seeds this time.`, cx, 306, { size: 19, color: DIM, align: 'center', weight: '400' });
  text(ctx, `Score ${game.score}   ·   Steps ${game.steps}   ·   Seeds ${game.seedsHeld}/3`, cx, 356, {
    size: 21, color: INK, align: 'center', weight: '700',
  });
  roundedRect(ctx, cx - 190, 420, 380, 52, 14);
  ctx.fillStyle = '#ffb85c';
  ctx.fill();
  text(ctx, '↻  TRY THIS GARDEN AGAIN', cx, 447, { size: 20, color: '#3a1e05', align: 'center', weight: '700' });
  text(ctx, 'or press R', cx, 500, { size: 15, color: DIM, align: 'center', weight: '400' });
}

export function drawVictory(ctx, game) {
  dimStage(ctx, 0.45);
  const cx = STAGE.width / 2;
  panelBox(ctx, cx - 370, 130, 740, 460, 'rgba(10,38,34,0.95)');
  text(ctx, '☀  THE GARDEN WAKES  ☀', cx, 205, { size: 44, color: GOLD, align: 'center', weight: '700' });
  text(ctx, 'Five gates opened. Dawn spills over the sunken paths,', cx, 262, { size: 19, color: INK, align: 'center', weight: '400' });
  text(ctx, 'and every Moon Seed you carried takes root.', cx, 292, { size: 19, color: INK, align: 'center', weight: '400' });
  drawStars(ctx, cx, 352, game.totalStars >= 12 ? 3 : game.totalStars >= 8 ? 2 : 1);
  text(ctx, `Final score  ${game.score}`, cx, 420, { size: 30, color: GOLD, align: 'center', weight: '700' });
  text(ctx, `${game.totalStars} of 15 stars  ·  ${game.totalSteps} steps walked`, cx, 462, {
    size: 18, color: DIM, align: 'center', weight: '400',
  });
  roundedRect(ctx, cx - 220, 500, 440, 52, 14);
  ctx.fillStyle = '#7dff9a';
  ctx.fill();
  text(ctx, '▶  KEEP GOING — ENDLESS GARDENS', cx, 527, { size: 19, color: '#0d3a22', align: 'center', weight: '700' });
}
