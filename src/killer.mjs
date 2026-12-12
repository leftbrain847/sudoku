// Killer Sudoku rules, shared by the page, the bank generator and the tests. Pure: no DOM, no storage.
// A puzzle is { id, difficulty, cages: [{ s: sum, c: [cell, ...] }], solution: '81 digits' }; cells are 0..80, row-major.
import { CONFIG } from './config.mjs';

const N = CONFIG.game.size;
const B = CONFIG.game.box;
export const CELLS = N * N;
export const ALL = ((1 << (N + 1)) - 1) & ~1; // bits 1..N
export const HOUSE_SUM = (N * (N + 1)) / 2;

export const bit = (d) => 1 << d;
export const popcount = (m) => { let c = 0; while (m) { m &= m - 1; c++; } return c; };
export const digitsOf = (m) => { const out = []; for (let d = 1; d <= N; d++) if (m & bit(d)) out.push(d); return out; };
const lowDigit = (m) => 31 - Math.clz32(m & -m);
export const rowOf = (i) => Math.floor(i / N);
export const colOf = (i) => i % N;
export const boxOf = (i) => Math.floor(rowOf(i) / B) * B + Math.floor(colOf(i) / B);

// The 27 houses: rows 0–8, columns 9–17, boxes 18–26.
export const HOUSES = (() => {
  const h = [];
  for (let r = 0; r < N; r++) h.push(Array.from({ length: N }, (_, c) => r * N + c));
  for (let c = 0; c < N; c++) h.push(Array.from({ length: N }, (_, r) => r * N + c));
  for (let b = 0; b < N; b++) h.push([...Array(CELLS).keys()].filter((i) => boxOf(i) === b));
  return h;
})();
export const PEERS = Array.from({ length: CELLS }, (_, i) =>
  [...Array(CELLS).keys()].filter((j) => j !== i && (rowOf(j) === rowOf(i) || colOf(j) === colOf(i) || boxOf(j) === boxOf(i))));

// combos[n][s]: every set of n distinct digits summing to s, as bit masks.
export const COMBOS = (() => {
  const t = Array.from({ length: N + 1 }, () => ({}));
  for (let m = 0; m <= ALL; m += 2) {
    if (m & ~ALL) continue;
    const ds = digitsOf(m);
    const s = ds.reduce((a, b) => a + b, 0);
    (t[ds.length][s] ??= []).push(m);
  }
  return t;
})();
export const combosFor = (size, sum) => COMBOS[size]?.[sum] ?? [];

// Cell → cage index, and the other cells of each cell's cage.
export function cageIndex(cages) {
  const of = new Array(CELLS).fill(-1);
  cages.forEach((g, k) => g.c.forEach((i) => { of[i] = k; }));
  return of;
}

// Structural checks on a puzzle: cages cover every cell once, are connected, sizes and sums possible.
export function checkShape(p) {
  const of = cageIndex(p.cages);
  if (of.some((k) => k < 0)) return 'a cell is in no cage';
  if (p.cages.reduce((a, g) => a + g.c.length, 0) !== CELLS) return 'a cell is in two cages';
  for (const g of p.cages) {
    if (!combosFor(g.c.length, g.s).length) return `cage sum ${g.s} impossible for ${g.c.length} cells`;
    const seen = new Set([g.c[0]]);
    const q = [g.c[0]];
    while (q.length) {
      const i = q.pop();
      for (const j of neighbours(i)) if (g.c.includes(j) && !seen.has(j)) { seen.add(j); q.push(j); }
    }
    if (seen.size !== g.c.length) return 'a cage is not connected';
  }
  return null;
}
export function neighbours(i) {
  const r = rowOf(i), c = colOf(i), out = [];
  if (r > 0) out.push(i - N);
  if (r < N - 1) out.push(i + N);
  if (c > 0) out.push(i - 1);
  if (c < N - 1) out.push(i + 1);
  return out;
}

// ---- Exact solver: backtracking with cage-combination pruning. Returns up to `limit` solutions. ----
export function solveAll(p, limit = 2) {
  const of = cageIndex(p.cages);
  const cageCombos = p.cages.map((g) => combosFor(g.c.length, g.s));
  const grid = new Array(CELLS).fill(0);
  const row = new Array(N).fill(0), col = new Array(N).fill(0), box = new Array(N).fill(0);
  const used = new Array(p.cages.length).fill(0);
  const out = [];
  // allow[k]: digits still open to cage k (union of its combinations that contain what it already holds), kept current.
  const allow = cageCombos.map((cs) => cs.reduce((m, c) => m | c, 0));
  const setAllow = (k) => { const u = used[k]; let a = 0; for (const c of cageCombos[k]) if ((c & u) === u) a |= c; allow[k] = a & ~u; };
  const RW = Array.from({ length: CELLS }, (_, i) => rowOf(i)), CL = Array.from({ length: CELLS }, (_, i) => colOf(i)), BX = Array.from({ length: CELLS }, (_, i) => boxOf(i));
  const houseUsed = (h) => (h < N ? row[h] : h < 2 * N ? col[h - N] : box[h - 2 * N]);
  const cand = new Array(CELLS).fill(0);
  const set = (i, d) => { const bd = bit(d); grid[i] = d; row[RW[i]] |= bd; col[CL[i]] |= bd; box[BX[i]] |= bd; used[of[i]] |= bd; setAllow(of[i]); };
  const unset = (i, d) => { const bd = ~bit(d); grid[i] = 0; row[RW[i]] &= bd; col[CL[i]] &= bd; box[BX[i]] &= bd; used[of[i]] &= bd; setAllow(of[i]); };
  const tryAll = (moves) => {
    for (const [i, d] of moves) {
      set(i, d);
      if (search()) return true;
      unset(i, d);
    }
    return false;
  };
  // Branch on whichever is tightest: the cell with fewest candidates, or the house digit with fewest places.
  const search = () => {
    let best = -1, bestCount = 99;
    for (let i = 0; i < CELLS; i++) {
      if (grid[i]) continue;
      const m = ALL & ~(row[RW[i]] | col[CL[i]] | box[BX[i]]) & allow[of[i]];
      cand[i] = m;
      const n = popcount(m);
      if (n === 0) return false;
      if (n < bestCount) { best = i; bestCount = n; }
    }
    if (best < 0) { out.push(grid.join('')); return out.length >= limit; }
    if (bestCount > 1) {
      let hBest = null, hCount = bestCount;
      for (let h = 0; h < HOUSES.length; h++) {
        const missing = ALL & ~houseUsed(h);
        for (let m = missing; m; m &= m - 1) {
          const d = lowDigit(m), bd = bit(d);
          const spots = [];
          for (const i of HOUSES[h]) if (!grid[i] && cand[i] & bd) spots.push(i);
          if (!spots.length) return false;
          if (spots.length < hCount) { hCount = spots.length; hBest = spots.map((i) => [i, d]); }
        }
      }
      if (hBest) return tryAll(hBest);
    }
    return tryAll(digitsOf(cand[best]).map((d) => [best, d]));
  };
  search();
  return out;
}
export const countSolutions = (p, limit = 2) => solveAll(p, limit).length;

// ---- Human-style solver (the grader). Uses only the techniques in CONFIG.grader; reports the hardest tier used. ----
export function gradePuzzle(p, cfg = CONFIG.grader) {
  const tierOf = Object.fromEntries(cfg.techniques.map((t) => [t.id, t.tier]));
  const of = cageIndex(p.cages);
  const cands = new Array(CELLS).fill(ALL);
  const vals = new Array(CELLS).fill(0);
  const cagePeers = Array.from({ length: CELLS }, (_, i) => p.cages[of[i]].c.filter((j) => j !== i));
  // cells that must differ: same house or same cage
  const sees = Array.from({ length: CELLS }, (_, i) => new Set([...PEERS[i], ...cagePeers[i]]));
  let broken = false;
  const used = {};
  let maxTier = 0;

  const place = (i, d) => {
    vals[i] = d; cands[i] = 0;
    for (const j of sees[i]) {
      if (!vals[j]) { cands[j] &= ~bit(d); if (!cands[j]) broken = true; }
    }
  };
  const restrict = (i, m) => {
    if (vals[i]) return false;
    const next = cands[i] & m;
    if (next === cands[i]) return false;
    cands[i] = next;
    if (!next) broken = true;
    return true;
  };

  // Every way to fill `cells` with distinct-where-they-see-each-other digits from their candidates summing to `target`;
  // returns the digits each cell can take in at least one such way, or null when none exists.
  const possibleFills = (cells, target) => {
    const poss = new Array(cells.length).fill(0);
    const pick = new Array(cells.length).fill(0);
    let any = false;
    const go = (k, left) => {
      if (k === cells.length) {
        if (left !== 0) return;
        any = true;
        for (let t = 0; t < cells.length; t++) poss[t] |= bit(pick[t]);
        return;
      }
      const rest = cells.length - k - 1;
      for (let m = cands[cells[k]]; m; m &= m - 1) {
        const d = lowDigit(m);
        if (d > left || left - d < rest || left - d > rest * N) continue;
        let clash = false;
        for (let t = 0; t < k; t++) if (pick[t] === d && sees[cells[k]].has(cells[t])) { clash = true; break; }
        if (clash) continue;
        pick[k] = d;
        go(k + 1, left - d);
      }
    };
    go(0, target);
    return any ? poss : null;
  };

  const unsolved = (cells) => cells.filter((i) => !vals[i]);
  const solvedSum = (cells) => cells.reduce((a, i) => a + vals[i], 0);

  // Valid combinations still open to a cage: digits for its empty cells that fit the cage sum and the candidates.
  const cageOptions = (g) => {
    const placed = g.c.reduce((m, i) => m | (vals[i] ? bit(vals[i]) : 0), 0);
    const open = unsolved(g.c);
    const opts = [];
    for (const c of combosFor(g.c.length, g.s)) {
      if ((c & placed) !== placed) continue;
      const rest = c & ~placed;
      // each open cell needs a digit from rest, all different: check by filling
      const poss = new Array(open.length).fill(0);
      const pick = [];
      let ok = false;
      const go = (k, avail) => {
        if (k === open.length) { ok = true; pick.forEach((d, t) => { poss[t] |= bit(d); }); return; }
        for (let m = cands[open[k]] & avail; m; m &= m - 1) { const d = lowDigit(m); pick[k] = d; go(k + 1, avail & ~bit(d)); }
      };
      go(0, rest);
      if (ok) opts.push({ rest, poss });
    }
    return { open, opts };
  };

  const techniques = {
    single() {
      for (let i = 0; i < CELLS; i++) if (!vals[i] && popcount(cands[i]) === 1) { place(i, lowDigit(cands[i])); return true; }
      for (const h of HOUSES) {
        const have = h.reduce((m, i) => m | (vals[i] ? bit(vals[i]) : 0), 0);
        for (let d = 1; d <= N; d++) {
          if (have & bit(d)) continue;
          const spots = h.filter((i) => !vals[i] && cands[i] & bit(d));
          if (spots.length === 1) { place(spots[0], d); return true; }
          if (!spots.length) broken = true;
        }
      }
      return false;
    },
    cageCombo() {
      let progress = false;
      for (const g of p.cages) {
        const { open, opts } = cageOptions(g);
        if (!open.length) continue;
        if (!opts.length) { broken = true; return false; }
        open.forEach((i, t) => { if (restrict(i, opts.reduce((m, o) => m | o.poss[t], 0))) progress = true; });
      }
      return progress;
    },
    cageConfine() {
      for (const g of p.cages) {
        const { open, opts } = cageOptions(g);
        if (!open.length || !opts.length) continue;
        const must = opts.reduce((m, o) => m & o.rest, ALL);
        for (const d of digitsOf(must)) {
          const spots = open.filter((i) => cands[i] & bit(d));
          for (const h of HOUSES) {
            if (!spots.every((i) => h.includes(i))) continue;
            let progress = false;
            for (const j of h) if (!g.c.includes(j) && restrict(j, ~bit(d))) progress = true;
            if (progress) return true;
          }
        }
      }
      return false;
    },
    rule45() { return applyRule45(regions.single); },
    rule45Multi() { return applyRule45(regions.multi); },
  };

  // 45 rule: a region of k whole houses sums to 45k. Cages wholly inside account for part; the innies (region cells in
  // cages that stick out) make up the rest, and the outies (the sticking-out cells) make up the remainder of those cages.
  const applyRule45 = (list) => {
    for (const { cells, houses } of list) {
      const inR = new Set(cells);
      let insideSum = 0, partialSum = 0;
      const innies = [], outies = [];
      for (const g of p.cages) {
        const n = g.c.filter((i) => inR.has(i)).length;
        if (!n) continue;
        if (n === g.c.length) { insideSum += g.s; continue; }
        partialSum += g.s;
        for (const i of g.c) (inR.has(i) ? innies : outies).push(i);
      }
      if (!innies.length) continue;
      const innieSum = HOUSE_SUM * houses - insideSum;
      for (const [group, total] of [[innies, innieSum], [outies, partialSum - innieSum]]) {
        const open = unsolved(group);
        if (!open.length || open.length > cfg.maxInnieCells) continue;
        const poss = possibleFills(open, total - solvedSum(group));
        if (!poss) { broken = true; return false; }
        let progress = false;
        open.forEach((i, t) => { if (restrict(i, poss[t])) progress = true; });
        if (progress) return true;
      }
    }
    return false;
  };
  const regions = { single: HOUSES.map((cells) => ({ cells, houses: 1 })), multi: [] };
  for (const span of cfg.multiSpans) {
    for (let start = 0; start + span <= N; start++) {
      const rows = [], cols = [];
      for (let k = start; k < start + span; k++) { rows.push(...HOUSES[k]); cols.push(...HOUSES[N + k]); }
      regions.multi.push({ cells: rows, houses: span }, { cells: cols, houses: span });
    }
  }

  const order = [...cfg.techniques].sort((a, b) => a.tier - b.tier);
  for (;;) {
    if (broken) break;
    if (vals.every((v) => v)) break;
    let moved = false;
    for (const t of order) {
      if (techniques[t.id]()) {
        used[t.id] = (used[t.id] ?? 0) + 1;
        maxTier = Math.max(maxTier, tierOf[t.id]);
        moved = true;
        break;
      }
      if (broken) break;
    }
    if (!moved) break;
  }
  const solved = !broken && vals.every((v) => v);
  return { solved, grid: vals.join(''), tier: solved ? maxTier : null, difficulty: solved ? cfg.difficulty[maxTier] : null, used, broken };
}

// ---- Game-state checks used by the page and tests ----
// Cells whose digit repeats in a row, column, box or cage.
export function duplicateCells(values, cages) {
  const bad = new Set();
  const groups = [...HOUSES, ...cages.map((g) => g.c)];
  for (const g of groups) {
    const seen = {};
    for (const i of g) if (values[i]) (seen[values[i]] ??= []).push(i);
    for (const list of Object.values(seen)) if (list.length > 1) list.forEach((i) => bad.add(i));
  }
  return bad;
}
// Cages whose cells are all filled and whose digits don't add up to the cage sum.
export function badCageSums(values, cages) {
  return cages.map((g, k) => [g, k]).filter(([g]) => g.c.every((i) => values[i]) && g.c.reduce((a, i) => a + values[i], 0) !== g.s).map(([, k]) => k);
}
// Over-full: a cage whose filled digits already exceed its sum.
export function cageOverflow(values, g) {
  return g.c.reduce((a, i) => a + (values[i] || 0), 0) > g.s;
}
export function isSolved(values, cages) {
  return values.every((v) => v >= 1 && v <= N) && duplicateCells(values, cages).size === 0 && badCageSums(values, cages).length === 0;
}
