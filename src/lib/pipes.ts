// Pipe Flow game logic: board, water flow and payout (placeholder maths).
export const ROWS = 4;
export const COLS = 5;

export const U = 1, R = 2, D = 4, L = 8;
export type Dir = typeof U | typeof R | typeof D | typeof L;
export const DIRS: Dir[] = [U, R, D, L];

export type Cell = { mask: number; gold: boolean };
export type Board = Cell[][];

const CHAR_TO_MASK: Record<string, number> = {
  "━": R | L, "┃": U | D,
  "┏": D | R, "┓": D | L, "┗": U | R, "┛": U | L,
  "┣": U | D | R, "┫": U | D | L, "┳": L | R | D, "┻": L | R | U,
  "╋": U | R | D | L,
};

/** Parse rows like "━━┳━━"; a "*" after a tile marks it gold. */
export function parseBoard(rows: string[]): Board {
  return rows.map((row) => {
    const cells: Cell[] = [];
    for (const ch of row) {
      if (ch === "*") {
        const last = cells[cells.length - 1];
        if (last) last.gold = true;
        continue;
      }
      const mask = CHAR_TO_MASK[ch];
      if (mask === undefined) throw new Error(`Unknown tile ${ch}`);
      cells.push({ mask, gold: false });
    }
    return cells;
  });
}

const WEIGHTS: [number, number][] = [
  [R | L, 22], [U | D, 10],
  [D | R, 8], [D | L, 8], [U | R, 8], [U | L, 8],
  [U | D | R, 5], [U | D | L, 5], [L | R | D, 5], [L | R | U, 5],
  [15, 6],
];
const TOTAL_WEIGHT = WEIGHTS.reduce((s, [, w]) => s + w, 0);

export function randomCell(rand: () => number = Math.random): Cell {
  let r = rand() * TOTAL_WEIGHT;
  let mask = R | L;
  for (const [m, w] of WEIGHTS) {
    if (r < w) { mask = m; break; }
    r -= w;
  }
  return { mask, gold: rand() < 0.03 };
}

export function randomBoard(rand: () => number = Math.random): Board {
  return Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => randomCell(rand)));
}

const opposite = (d: Dir): Dir => (d === U ? D : d === D ? U : d === L ? R : L);
const step = (d: Dir): [number, number] => (d === U ? [-1, 0] : d === D ? [1, 0] : d === L ? [0, -1] : [0, 1]);

export type FlowCell = { dist: number; entry: Dir; network: number };
export type Network = { id: number; cells: string[]; wins: boolean; outlets: number[]; gold: number };
export type FlowResult = {
  cells: Map<string, FlowCell>;
  networks: Network[];
  maxDist: number;
};

export const key = (r: number, c: number) => `${r},${c}`;

/** Water enters each left-column cell open to the left and spreads one cell per step. */
export function computeFlow(board: Board): FlowResult {
  const cells = new Map<string, FlowCell>();
  const networks: Network[] = [];
  const queue: [number, number][] = [];

  // Assign network ids by connected component first, from each inlet.
  for (let r = 0; r < ROWS; r++) {
    const cell = board[r]?.[0];
    if (!cell || !(cell.mask & L)) continue;
    cells.set(key(r, 0), { dist: 0, entry: L, network: -1 });
    queue.push([r, 0]);
  }
  // Multi-source BFS for distances.
  for (let i = 0; i < queue.length; i++) {
    const pos = queue[i];
    if (!pos) continue;
    const [r, c] = pos;
    const here = cells.get(key(r, c));
    const mask = board[r]?.[c]?.mask ?? 0;
    if (!here) continue;
    for (const d of DIRS) {
      if (!(mask & d)) continue;
      const [dr, dc] = step(d);
      const nr = r + dr, nc = c + dc;
      const next = board[nr]?.[nc];
      if (!next || !(next.mask & opposite(d))) continue;
      const k = key(nr, nc);
      if (cells.has(k)) continue;
      cells.set(k, { dist: here.dist + 1, entry: opposite(d), network: -1 });
      queue.push([nr, nc]);
    }
  }
  // Components among wet cells.
  for (const [k, fc] of cells) {
    if (fc.network !== -1) continue;
    const id = networks.length;
    const net: Network = { id, cells: [], wins: false, outlets: [], gold: 0 };
    networks.push(net);
    const stack = [k];
    fc.network = id;
    while (stack.length) {
      const cur = stack.pop()!;
      net.cells.push(cur);
      const [r, c] = cur.split(",").map(Number) as [number, number];
      const cell = board[r]?.[c];
      if (!cell) continue;
      if (cell.gold) net.gold++;
      if (c === COLS - 1 && cell.mask & R) { net.wins = true; net.outlets.push(r); }
      for (const d of DIRS) {
        if (!(cell.mask & d)) continue;
        const [dr, dc] = step(d);
        const nk = key(r + dr, c + dc);
        const nfc = cells.get(nk);
        const next = board[r + dr]?.[c + dc];
        if (!nfc || !next || !(next.mask & opposite(d)) || nfc.network !== -1) continue;
        nfc.network = id;
        stack.push(nk);
      }
    }
  }
  let maxDist = 0;
  for (const fc of cells.values()) maxDist = Math.max(maxDist, fc.dist);
  return { cells, networks, maxDist };
}

/** Placeholder maths: each cell of a winning network pays 0.4× bet; a gold pipe in it doubles that network. */
export const PAY_PER_CELL = 0.4;
export const GOLD_MULTIPLIER = 2;

export function networkWin(net: Network, bet: number): number {
  if (!net.wins) return 0;
  const mult = net.gold > 0 ? GOLD_MULTIPLIER : 1;
  return Math.round(net.cells.length * PAY_PER_CELL * bet * mult * 100) / 100;
}

export function totalWin(flow: FlowResult, bet: number): number {
  return Math.round(flow.networks.reduce((s, n) => s + networkWin(n, bet), 0) * 100) / 100;
}

/** Outlet effect strength: strong once the win reaches 5× bet. Outlet count does not affect money. */
export function outletStrength(win: number, bet: number): "weak" | "strong" {
  return win >= bet * 5 ? "strong" : "weak";
}

export const PRESETS = {
  near: parseBoard(["━━━━┃", "┃┏┛┃┏", "┗━┓┃┛", "┃┗┻┓┃"]),
  small: parseBoard(["┃┏┓┃┛", "━━━━━", "┗┛┏┃┓", "┃┗┛┏┃"]),
  big: parseBoard(["━━┳━━", "┃┏╋┓┏", "┏┻╋*┻╋", "┗━┛┃┛"]),
} satisfies Record<string, Board>;
export type PresetName = keyof typeof PRESETS;
