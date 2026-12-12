// Maze generation and pathfinding for Emberwick.
// A maze is a grid of cells; each cell records which of its four walls stand.
// Generation carves a spanning tree (recursive backtracker), then braids a
// few walls away so alternate routes exist and a wrong turn is a choice,
// not a dead sentence. Everything is seeded, so a level is reproducible.

export const DIRECTIONS = [
  { name: 'north', dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { name: 'east', dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { name: 'south', dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { name: 'west', dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

// Small deterministic PRNG (mulberry32) so ?seed= replays the same garden.
export function makeSeededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function cellKey(x, y) {
  return `${x},${y}`;
}

function freshCell(x, y) {
  return { x, y, walls: { n: true, e: true, s: true, w: true }, visited: false };
}

export function generateMaze(cols, rows, seed, braidFraction = 0.14) {
  const random = makeSeededRandom(seed);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    const row = [];
    for (let x = 0; x < cols; x++) row.push(freshCell(x, y));
    cells.push(row);
  }
  const inside = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows;

  // Recursive backtracker, written iteratively so big gardens stay safe.
  const stack = [cells[0][0]];
  cells[0][0].visited = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = DIRECTIONS.filter((d) => {
      const nx = current.x + d.dx;
      const ny = current.y + d.dy;
      return inside(nx, ny) && !cells[ny][nx].visited;
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[Math.floor(random() * options.length)];
    const next = cells[current.y + dir.dy][current.x + dir.dx];
    current.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.visited = true;
    stack.push(next);
  }

  // Braiding: knock down a share of interior walls to open loops. Loops are
  // what make the flare, the dash and the wisps matter — there is a way
  // around, if you can find it before the timer does.
  const braidWalls = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (x + 1 < cols && cells[y][x].walls.e) braidWalls.push([x, y, DIRECTIONS[1]]);
      if (y + 1 < rows && cells[y][x].walls.s) braidWalls.push([x, y, DIRECTIONS[2]]);
    }
  }
  for (let i = braidWalls.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [braidWalls[i], braidWalls[j]] = [braidWalls[j], braidWalls[i]];
  }
  const braidCount = Math.floor(braidWalls.length * braidFraction);
  for (let i = 0; i < braidCount; i++) {
    const [x, y, dir] = braidWalls[i];
    cells[y][x].walls[dir.wall] = false;
    cells[y + dir.dy][x + dir.dx].walls[dir.opposite] = false;
  }

  return { cols, rows, cells, seed };
}

// Open neighbours of a cell: where the keeper can actually walk.
export function openNeighbours(maze, x, y) {
  const cell = maze.cells[y][x];
  const result = [];
  for (const dir of DIRECTIONS) {
    if (cell.walls[dir.wall]) continue;
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (nx >= 0 && ny >= 0 && nx < maze.cols && ny < maze.rows) {
      result.push({ x: nx, y: ny, dir });
    }
  }
  return result;
}

// Breadth-first distances from one cell to everywhere reachable.
export function distanceField(maze, fromX, fromY) {
  const dist = new Map([[cellKey(fromX, fromY), 0]]);
  const queue = [{ x: fromX, y: fromY }];
  for (let head = 0; head < queue.length; head++) {
    const { x, y } = queue[head];
    const d = dist.get(cellKey(x, y));
    for (const next of openNeighbours(maze, x, y)) {
      const key = cellKey(next.x, next.y);
      if (!dist.has(key)) {
        dist.set(key, d + 1);
        queue.push(next);
      }
    }
  }
  return dist;
}

// Shortest walking route between two cells, inclusive of both ends.
// Powers click-to-walk, wisp hunting and the par step count.
export function findPath(maze, fromX, fromY, toX, toY) {
  if (fromX === toX && fromY === toY) return [{ x: fromX, y: fromY }];
  const cameFrom = new Map([[cellKey(fromX, fromY), null]]);
  const queue = [{ x: fromX, y: fromY }];
  for (let head = 0; head < queue.length; head++) {
    const { x, y } = queue[head];
    if (x === toX && y === toY) break;
    for (const next of openNeighbours(maze, x, y)) {
      const key = cellKey(next.x, next.y);
      if (!cameFrom.has(key)) {
        cameFrom.set(key, { x, y });
        queue.push(next);
      }
    }
  }
  if (!cameFrom.has(cellKey(toX, toY))) return null;
  const path = [];
  let cursor = { x: toX, y: toY };
  while (cursor) {
    path.push(cursor);
    cursor = cameFrom.get(cellKey(cursor.x, cursor.y));
  }
  return path.reverse();
}

// Par: the honest step count of the ideal run — start to every Moon Seed in
// the best order, then to the gate. Shown in the HUD so efficiency is a
// visible target, and used for the level-complete star rating.
export function computeParSteps(maze, start, seeds, exit) {
  const stops = [start, ...seeds, exit];
  const legs = new Map();
  const legBetween = (a, b) => {
    const key = `${a.x},${a.y}>${b.x},${b.y}`;
    if (!legs.has(key)) {
      const path = findPath(maze, a.x, a.y, b.x, b.y);
      legs.set(key, path ? path.length - 1 : Infinity);
    }
    return legs.get(key);
  };
  const orders = permutations(seeds.map((_, i) => i));
  let best = Infinity;
  for (const order of orders) {
    let total = 0;
    let at = start;
    for (const index of order) {
      total += legBetween(at, seeds[index]);
      at = seeds[index];
    }
    total += legBetween(at, exit);
    if (total < best) best = total;
  }
  void stops;
  return best;
}

function permutations(items) {
  if (items.length <= 1) return [items];
  const out = [];
  for (let i = 0; i < items.length; i++) {
    const rest = [...items.slice(0, i), ...items.slice(i + 1)];
    for (const tail of permutations(rest)) out.push([items[i], ...tail]);
  }
  return out;
}

// Pick spread-out landmark cells: far from the start and far from each
// other, so collecting the three Moon Seeds means crossing the garden.
export function pickSpreadCells(maze, start, count, random, avoid = []) {
  const fromStart = distanceField(maze, start.x, start.y);
  const blocked = new Set(avoid.map((c) => cellKey(c.x, c.y)));
  blocked.add(cellKey(start.x, start.y));
  const candidates = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (blocked.has(cellKey(x, y))) continue;
      candidates.push({ x, y, reach: fromStart.get(cellKey(x, y)) ?? 0 });
    }
  }
  candidates.sort((a, b) => b.reach - a.reach);
  const pool = candidates.slice(0, Math.max(count * 14, 24));
  const chosen = [];
  while (chosen.length < count && pool.length > 0) {
    let bestIndex = 0;
    let bestScore = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const c = pool[i];
      let nearest = c.reach;
      for (const other of chosen) {
        nearest = Math.min(nearest, Math.abs(c.x - other.x) + Math.abs(c.y - other.y));
      }
      const score = nearest + random() * 3;
      if (score > bestScore) {
        bestScore = score;
        bestIndex = i;
      }
    }
    chosen.push(pool.splice(bestIndex, 1)[0]);
  }
  return chosen.map(({ x, y }) => ({ x, y }));
}
