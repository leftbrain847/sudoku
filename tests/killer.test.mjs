// Rules and solvers on small hand-made cases.
import { test } from 'node:test';
import assert from 'node:assert';
import { CONFIG } from '../src/config.mjs';
import { combosFor, digitsOf, gradePuzzle, isSolved, solveAll, duplicateCells, badCageSums, checkShape } from '../src/killer.mjs';

const SOL = '534678912672195348198342567859761423426853791713924856961537284287419635345286179';
const grid = SOL.split('').map(Number);
// Every cell its own cage: one solution, and only singles needed (tier 1).
const singletons = { cages: grid.map((d, i) => ({ s: d, c: [i] })), solution: SOL };
// Each row as one cage of 45: says nothing beyond sudoku rules, so many solutions.
const rows = { cages: Array.from({ length: 9 }, (_, r) => ({ s: 45, c: Array.from({ length: 9 }, (_, c) => r * 9 + c) })), solution: SOL };

test('cage combinations', () => {
  assert.deepEqual(combosFor(2, 3).map(digitsOf), [[1, 2]]);
  assert.deepEqual(combosFor(2, 17).map(digitsOf), [[8, 9]]);
  assert.equal(combosFor(3, 15).length, 8);
  assert.deepEqual(combosFor(2, 2), []);
});

test('backtracking solver: one solution vs many', () => {
  assert.deepEqual(solveAll(singletons, 2), [SOL]);
  assert.equal(solveAll(rows, 2).length, 2);
});

test('grader rates a giveaway easy and gives up on an ambiguous layout', () => {
  const g = gradePuzzle(singletons);
  assert.ok(g.solved);
  assert.equal(g.difficulty, CONFIG.grader.difficulty[1]);
  assert.equal(gradePuzzle(rows).solved, false);
});

test('shape check catches bad cages', () => {
  assert.equal(checkShape(singletons), null);
  assert.match(checkShape({ cages: singletons.cages.slice(1) }), /no cage/);
  const split = { cages: [{ s: 3, c: [0, 2] }, ...singletons.cages.filter((g) => g.c[0] !== 0 && g.c[0] !== 2)] };
  assert.match(checkShape(split), /not connected/);
});

test('duplicate and cage-sum checks, win detection', () => {
  assert.ok(isSolved(grid, singletons.cages));
  const v = grid.slice();
  [v[0], v[1]] = [v[1], v[0]]; // swaps two cells in row 0: columns and cages now wrong
  assert.ok(!isSolved(v, singletons.cages));
  assert.deepEqual(badCageSums(v, singletons.cages), [0, 1]);
  const d = grid.slice();
  d[1] = d[0]; // repeat in row 0
  assert.ok(duplicateCells(d, []).has(0) && duplicateCells(d, []).has(1));
  const cageDup = [{ s: 10, c: [0, 9] }];
  const e = new Array(81).fill(0);
  e[0] = 5; e[9] = 5; // same column too, but the cage alone also flags it
  assert.ok(duplicateCells(e, cageDup).has(9));
  assert.ok(!isSolved(grid.map((x, i) => (i === 80 ? 0 : x)), singletons.cages));
});
