// Play state: entering, pencil marks, erase, undo stack, mistakes, win, saved progress.
import { test } from 'node:test';
import assert from 'node:assert';
import { createGame, erase, input, mistakes, saveState, undo } from '../src/engine.mjs';

const SOL = '534678912672195348198342567859761423426853791713924856961537284287419635345286179';
const cages = [{ s: 12, c: [0, 1, 2] }, ...SOL.split('').map((d, i) => ({ s: +d, c: [i] })).slice(3)];
const puzzle = { id: 7, difficulty: 'easy', cages, solution: SOL };

test('enter, re-enter clears, erase, undo in order', () => {
  const g = createGame(puzzle);
  assert.ok(input(g, 0, 5));
  assert.equal(g.values[0], 5);
  input(g, 0, 5);
  assert.equal(g.values[0], 0, 'same digit again clears');
  input(g, 0, 4);
  erase(g, 0);
  assert.equal(g.values[0], 0);
  assert.equal(undo(g), 0); // undo erase
  assert.equal(g.values[0], 4);
  undo(g); // undo 4
  undo(g); // undo clear
  assert.equal(g.values[0], 5);
  undo(g);
  assert.equal(g.values[0], 0);
  assert.equal(undo(g), null, 'empty stack');
});

test('pencil marks toggle, and a placed digit clears that mark from peers and cage', () => {
  const g = createGame(puzzle);
  input(g, 1, 3, true);
  input(g, 1, 4, true);
  input(g, 10, 3, true);
  input(g, 1, 4, true);
  assert.equal(g.pencil[1], 1 << 3);
  input(g, 0, 3); // row 0, cage with cell 1, box with cell 10
  assert.equal(g.pencil[1], 0);
  assert.equal(g.pencil[10], 0);
  undo(g);
  assert.equal(g.pencil[1], 1 << 3, 'undo restores peers marks');
  assert.equal(g.pencil[10], 1 << 3);
  assert.equal(input(g, 0, 5) && input(g, 0, 6, true), false, 'no marks on a filled cell');
});

test('mistakes: wrong digits and repeats, and per-box slips for sharing', () => {
  const g = createGame(puzzle);
  input(g, 0, 9);
  assert.ok(mistakes(g).has(0));
  assert.equal(g.slips[0], 1);
  input(g, 0, 5);
  assert.ok(!mistakes(g).has(0));
  assert.equal(g.slips[0], 1, 'a slip stays counted');
});

test('win detection, and a won game takes no more moves', () => {
  const g = createGame(puzzle);
  for (let i = 0; i < 81; i++) if (i !== 2) input(g, i, Number(SOL[i]));
  assert.equal(g.done, false);
  input(g, 2, Number(SOL[2]));
  assert.equal(g.done, true);
  assert.equal(input(g, 3, 1), false);
  assert.equal(undo(g), null);
});

test('saved progress restores; junk or another puzzle is ignored', () => {
  const g = createGame(puzzle);
  input(g, 0, 5);
  input(g, 4, 2, true);
  g.elapsedMs = 61234;
  const back = createGame(puzzle, JSON.parse(JSON.stringify(saveState(g))));
  assert.equal(back.values[0], 5);
  assert.equal(back.pencil[4], 1 << 2);
  assert.equal(back.elapsedMs, 61234);
  assert.equal(createGame(puzzle, { ...saveState(g), id: 8 }).values[0], 0);
  assert.equal(createGame(puzzle, { id: 7, values: 'x', done: true }).done, false);
});
