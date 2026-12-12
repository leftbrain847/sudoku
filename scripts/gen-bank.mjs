#!/usr/bin/env node
// Build the puzzle bank at build time (never on the phone): random solved grid → cage partition → proven unique by
// the exact solver → rated by the human-style grader. Unsolvable-by-grader or non-unique puzzles are thrown away.
//   node scripts/gen-bank.mjs            # writes puzzles.json per CONFIG.bank
//   node scripts/gen-bank.mjs --count 20 --out /tmp/x.json
import { writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CONFIG } from '../src/config.mjs';
import { CELLS, bit, boxOf, checkShape, colOf, countSolutions, gradePuzzle, neighbours, rowOf, solveAll } from '../src/killer.mjs';

const N = CONFIG.game.size;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function randomGrid(r) {
  const g = new Array(CELLS).fill(0);
  const ok = (i, d) => {
    for (let j = 0; j < CELLS; j++) if (g[j] === d && (rowOf(j) === rowOf(i) || colOf(j) === colOf(i) || boxOf(j) === boxOf(i))) return false;
    return true;
  };
  const fill = (i) => {
    if (i === CELLS) return true;
    for (const d of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9].slice(0, N), r)) {
      if (!ok(i, d)) continue;
      g[i] = d;
      if (fill(i + 1)) return true;
    }
    g[i] = 0;
    return false;
  };
  fill(0);
  return g;
}

function drawSize(weights, r) {
  const entries = Object.entries(weights).map(([k, w]) => [Number(k), w]).filter(([k, w]) => w > 0 && k >= CONFIG.bank.cageMin && k <= CONFIG.bank.cageMax);
  const total = entries.reduce((a, [, w]) => a + w, 0);
  let x = r() * total;
  for (const [k, w] of entries) { x -= w; if (x < 0) return k; }
  return entries[entries.length - 1][0];
}

// Grow cages from random seed cells; a cage never repeats a digit. Leftover singletons merge into a neighbour cage
// when the weights don't want singletons and the merge is allowed.
export function partition(grid, weights, r) {
  const of = new Array(CELLS).fill(-1);
  const cages = [];
  for (const start of shuffle([...Array(CELLS).keys()], r)) {
    if (of[start] >= 0) continue;
    const want = drawSize(weights, r);
    const cells = [start];
    let digits = bit(grid[start]);
    of[start] = cages.length;
    while (cells.length < want) {
      const opts = [...new Set(cells.flatMap(neighbours))].filter((j) => of[j] < 0 && !(digits & bit(grid[j])));
      if (!opts.length) break;
      const j = opts[Math.floor(r() * opts.length)];
      cells.push(j); of[j] = cages.length; digits |= bit(grid[j]);
    }
    cages.push(cells);
  }
  if (!weights[1]) {
    for (let k = 0; k < cages.length; k++) {
      if (cages[k].length !== 1) continue;
      const i = cages[k][0];
      const targets = shuffle(neighbours(i).map((j) => of[j]), r).filter((t) => t !== k && cages[t].length < CONFIG.bank.cageMax && !cages[t].some((j) => grid[j] === grid[i]));
      if (!targets.length) continue;
      const t = targets[0];
      cages[t].push(i); of[i] = t; cages[k] = [];
    }
  }
  return toPuzzle(grid, cages.filter((c) => c.length));
}

function toPuzzle(grid, cageCells) {
  const cages = cageCells.map((c) => [...c].sort((a, b) => a - b)).sort((a, b) => a[0] - b[0]).map((c) => ({ s: c.reduce((a, i) => a + grid[i], 0), c }));
  return { cages, solution: grid.join('') };
}

// Split a cage into two connected parts (or peel off one cell if no clean split exists).
function splitCage(cells, r) {
  for (const start of shuffle([...cells], r)) {
    const order = [start];
    for (let k = 0; k < order.length; k++) for (const j of neighbours(order[k])) if (cells.includes(j) && !order.includes(j)) order.push(j);
    const a = order.slice(0, Math.floor(cells.length / 2));
    const b = cells.filter((i) => !a.includes(i));
    if (connected(b)) return [a, b];
  }
  return [[cells[0]], cells.slice(1)];
}
function connected(cells) {
  if (!cells.length) return false;
  const seen = new Set([cells[0]]);
  const q = [cells[0]];
  while (q.length) for (const j of neighbours(q.pop())) if (cells.includes(j) && !seen.has(j)) { seen.add(j); q.push(j); }
  return seen.size === cells.length;
}

// Where the grader gets stuck, split the cage of a stuck cell and grade again: more, smaller cages add information.
// Returns the graded puzzle once the grader finishes it, or null if the repair budget runs out.
export function repairUntilGraded(p, r, budget = CONFIG.bank.maxRepairs) {
  const grid = p.solution.split('').map(Number);
  let cageCells = p.cages.map((g) => g.c);
  for (let tries = 0; tries <= budget; tries++) {
    const cur = toPuzzle(grid, cageCells);
    const g = gradePuzzle(cur);
    if (g.solved) return { puzzle: cur, grade: g };
    const stuck = [...Array(CELLS).keys()].filter((i) => g.grid[i] === '0' && cageCells.find((c) => c.includes(i)).length > 1);
    if (!stuck.length) return null;
    const i = stuck[Math.floor(r() * stuck.length)];
    const k = cageCells.findIndex((c) => c.includes(i));
    cageCells = [...cageCells.slice(0, k), ...splitCage(cageCells[k], r), ...cageCells.slice(k + 1)];
  }
  return null;
}

export function generateBank({ count = CONFIG.bank.count, seed = CONFIG.bank.seed, mix = CONFIG.bank.mix, log = () => {} } = {}) {
  const r = rng(seed);
  const labels = Object.keys(mix);
  const quota = Object.fromEntries(labels.map((l) => [l, Math.round(count * mix[l])]));
  quota[labels[labels.length - 1]] += count - Object.values(quota).reduce((a, b) => a + b, 0);
  const got = Object.fromEntries(labels.map((l) => [l, []]));
  const stats = { grids: 0, notUnique: 0, graderStuck: 0, overQuota: 0 };
  for (let attempt = 0; attempt < CONFIG.bank.maxAttempts && labels.some((l) => got[l].length < quota[l]); attempt++) {
    const aim = labels.filter((l) => got[l].length < quota[l])[attempt % labels.filter((l) => got[l].length < quota[l]).length];
    stats.grids++;
    const grid = randomGrid(r);
    const graded = repairUntilGraded(partition(grid, CONFIG.bank.sizeWeights[aim], r), r);
    if (!graded) { stats.graderStuck++; continue; }
    const { puzzle: p, grade: g } = graded;
    if (got[g.difficulty].length >= quota[g.difficulty]) { stats.overQuota++; continue; }
    // the proof: the backtracking solver must find exactly one solution, and it must be the grader's
    const sols = solveAll(p, 2);
    if (sols.length !== 1 || sols[0] !== p.solution || g.grid !== p.solution) { stats.notUnique++; continue; }
    got[g.difficulty].push({ difficulty: g.difficulty, ...p });
    log(`${labels.map((l) => `${l} ${got[l].length}/${quota[l]}`).join('  ')}  (grids ${stats.grids})`);
  }
  // Interleave difficulties in a seeded shuffle so each week mixes them; ids are stable positions.
  const puzzles = shuffle(labels.flatMap((l) => got[l]), r).map((p, k) => ({ id: k + 1, ...p }));
  for (const p of puzzles) {
    const bad = checkShape(p);
    if (bad) throw new Error(`puzzle ${p.id}: ${bad}`);
    if (countSolutions(p, 2) !== 1) throw new Error(`puzzle ${p.id} is not unique`);
  }
  return { puzzles, quota, stats };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2);
  const val = (f) => { const k = args.indexOf(f); return k >= 0 ? args[k + 1] : undefined; };
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const count = Number(val('--count') ?? CONFIG.bank.count);
  const out = val('--out') ?? join(root, CONFIG.bank.file);
  const t0 = Date.now();
  const { puzzles, quota, stats } = generateBank({ count, log: (s) => process.stderr.write(`\r${s}`) });
  process.stderr.write('\n');
  const mix = puzzles.reduce((m, p) => ({ ...m, [p.difficulty]: (m[p.difficulty] ?? 0) + 1 }), {});
  const file = { version: 1, seed: CONFIG.bank.seed, generated: 'scripts/gen-bank.mjs', mix, puzzles };
  writeFileSync(out, `${JSON.stringify(file).replace(/\},\{"id"/g, '},\n{"id"')}\n`);
  console.log(`wrote ${puzzles.length} puzzles to ${out} in ${((Date.now() - t0) / 1000).toFixed(1)}s; mix ${JSON.stringify(mix)} (wanted ${JSON.stringify(quota)}); ${JSON.stringify(stats)}`);
  if (puzzles.length < count) { console.error(`short of ${count}: see stats`); process.exit(1); }
}
