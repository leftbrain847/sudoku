// Every bank puzzle: well-formed, exactly one solution (backtracking proof), the human-style grader finishes it,
// and the stored rating is what the grader says. Plus the bank's size and mix against CONFIG.
import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { CONFIG } from '../src/config.mjs';
import { checkShape, gradePuzzle, solveAll } from '../src/killer.mjs';

const bank = JSON.parse(readFileSync(new URL(`../${CONFIG.bank.file}`, import.meta.url), 'utf8'));
const { puzzles } = bank;

test('bank has 365+ puzzles with unique ids', () => {
  assert.ok(puzzles.length >= 365, `${puzzles.length} puzzles`);
  assert.equal(puzzles.length, CONFIG.bank.count);
  assert.equal(new Set(puzzles.map((p) => p.id)).size, puzzles.length);
});

test('difficulty mix matches the config quotas', () => {
  const mix = {};
  for (const p of puzzles) mix[p.difficulty] = (mix[p.difficulty] ?? 0) + 1;
  for (const [label, share] of Object.entries(CONFIG.bank.mix)) {
    assert.ok(Math.abs((mix[label] ?? 0) - share * puzzles.length) <= 1, `${label}: ${mix[label]} vs ${share * puzzles.length}`);
  }
  assert.deepEqual(mix, bank.mix);
});

test('every puzzle: valid cages, unique solution, grader solves it, rating matches', () => {
  for (const p of puzzles) {
    assert.equal(checkShape(p), null, `puzzle ${p.id}`);
    for (const g of p.cages) {
      assert.ok(g.c.length >= CONFIG.bank.cageMin && g.c.length <= CONFIG.bank.cageMax, `puzzle ${p.id} cage size ${g.c.length}`);
      assert.equal(g.s, g.c.reduce((a, i) => a + Number(p.solution[i]), 0), `puzzle ${p.id} cage sum`);
      assert.equal(new Set(g.c.map((i) => p.solution[i])).size, g.c.length, `puzzle ${p.id} cage repeats a digit`);
    }
    const sols = solveAll(p, 2);
    assert.deepEqual(sols, [p.solution], `puzzle ${p.id}: ${sols.length} solutions`);
    const g = gradePuzzle(p);
    assert.ok(g.solved, `puzzle ${p.id}: grader stuck`);
    assert.equal(g.grid, p.solution, `puzzle ${p.id}: grader grid`);
    assert.equal(g.difficulty, p.difficulty, `puzzle ${p.id}: rating`);
  }
});
