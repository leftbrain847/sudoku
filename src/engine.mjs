// Play state for one puzzle: entries, pencil marks, undo, mistakes, win. Pure (no DOM), so node --test covers it.
import { CONFIG } from './config.mjs';
import { CELLS, PEERS, bit, boxOf, cageIndex, duplicateCells, isSolved } from './killer.mjs';

export function createGame(puzzle, saved = null) {
  const s = {
    puzzle,
    cageOf: cageIndex(puzzle.cages),
    values: new Array(CELLS).fill(0),
    pencil: new Array(CELLS).fill(0), // bit masks of centre marks
    history: [], // each step: [{ i, v, p }] the cells' previous value and marks
    slips: new Array(CONFIG.game.size).fill(0), // wrong digits entered, per box (for the share grid)
    elapsedMs: 0,
    done: false,
  };
  if (saved && saved.id === puzzle.id) {
    const ok = (a) => Array.isArray(a) && a.length === CELLS && a.every((x) => Number.isInteger(x) && x >= 0);
    if (ok(saved.values) && saved.values.every((v) => v <= 9)) s.values = saved.values.slice();
    if (ok(saved.pencil)) s.pencil = saved.pencil.slice();
    if (Array.isArray(saved.slips) && saved.slips.length === s.slips.length) s.slips = saved.slips.map((n) => Number(n) || 0);
    s.elapsedMs = Number(saved.elapsedMs) || 0;
    s.done = saved.done === true && isSolved(s.values, puzzle.cages);
  }
  return s;
}

export const saveState = (s) => ({ id: s.puzzle.id, values: s.values, pencil: s.pencil, slips: s.slips, elapsedMs: Math.round(s.elapsedMs), done: s.done });


function commit(s, changes) {
  if (!changes.length) return false;
  s.history.push(changes);
  if (s.history.length > CONFIG.game.undoLimit) s.history.shift();
  return true;
}

// Enter digit d at cell i (pencil=false), or toggle centre mark d (pencil=true). Entering the same digit again clears it.
// Placing a digit also clears that digit's marks from the cell's row, column, box and cage. Returns true if anything changed.
export function input(s, i, d, pencil = false) {
  if (s.done || i < 0 || i >= CELLS || d < 1 || d > CONFIG.game.size) return false;
  const changes = [];
  const note = (j) => changes.push({ i: j, v: s.values[j], p: s.pencil[j] });
  if (pencil) {
    if (s.values[i]) return false;
    note(i);
    s.pencil[i] ^= bit(d);
  } else if (s.values[i] === d) {
    note(i);
    s.values[i] = 0;
  } else {
    note(i);
    s.values[i] = d;
    s.pencil[i] = 0;
    const cagePeers = s.puzzle.cages[s.cageOf[i]].c;
    for (const j of new Set([...PEERS[i], ...cagePeers])) if (j !== i && s.pencil[j] & bit(d)) { note(j); s.pencil[j] &= ~bit(d); }
    if (s.puzzle.solution && Number(s.puzzle.solution[i]) !== d) s.slips[boxOf(i)]++;
  }
  commit(s, changes);
  if (!pencil) s.done = isSolved(s.values, s.puzzle.cages);
  return true;
}

export function erase(s, i) {
  if (s.done || (!s.values[i] && !s.pencil[i])) return false;
  commit(s, [{ i, v: s.values[i], p: s.pencil[i] }]);
  s.values[i] = 0;
  s.pencil[i] = 0;
  return true;
}

export function undo(s) {
  if (s.done) return null;
  const step = s.history.pop();
  if (!step) return null;
  for (let k = step.length - 1; k >= 0; k--) { s.values[step[k].i] = step[k].v; s.pencil[step[k].i] = step[k].p; }
  return step[0].i;
}

// Cells to mark as mistakes: digits that differ from the solution, plus any repeat in a row/col/box/cage.
export function mistakes(s) {
  const bad = duplicateCells(s.values, s.puzzle.cages);
  if (s.puzzle.solution) s.values.forEach((v, i) => { if (v && Number(s.puzzle.solution[i]) !== v) bad.add(i); });
  return bad;
}
