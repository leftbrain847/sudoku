// Killer Sudoku page: draws the grid on a canvas and handles taps, the pad, keys, storage and the win screen.
// Rules live in killer.mjs and engine.mjs; the bank is inlined by scripts/build.mjs as BANK.
import { CONFIG } from './config.mjs';
import { CELLS, HOUSES, boxOf, colOf, duplicateCells, rowOf } from './killer.mjs';
import { createGame, erase, input, mistakes, saveState, undo } from './engine.mjs';
import { dailyIndex, formatTime, localDate, practiceIndex, shareText, shortDate } from './daily.mjs';

/* global BANK */
const GN = CONFIG.game.size;
const puzzles = BANK.puzzles;
const $ = (id) => document.getElementById(id);
const els = {
  board: $('board'), kind: $('kind'), day: $('day'), level: $('level'), time: $('time'), win: $('win'), winSub: $('win-sub'),
  shareText: $('share-text'), share: $('share'), again: $('again'), undo: $('undo'), erase: $('erase'), pencil: $('pencil'),
  pad: $('pad'), mode: $('mode'), gear: $('gear'), scrim: $('sheet-scrim'), sheetBody: $('sheet-body'), done: $('sheet-done'),
  toast: $('toast'), hint: $('hint'), stage: document.querySelector('.stage'),
};
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// localStorage can throw (private mode, blocked storage): then progress lasts this visit only.
function loadStore() {
  try { const v = JSON.parse(localStorage.getItem(CONFIG.storage.key) ?? '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}
function saveStore() {
  try { localStorage.setItem(CONFIG.storage.key, JSON.stringify(store)); } catch { /* storage blocked */ }
}

const store = loadStore();
store.settings ??= { showMistakes: CONFIG.game.showMistakesDefault };
let today = localDate();
let mode = 'daily';
let game = null;
let sel = 40;
let pencilMode = false;
let flash = { cells: new Set(), until: 0 };
let tickAt = performance.now();

function open(kind, idx) {
  mode = kind;
  const p = puzzles[idx];
  const slot = kind === 'daily' ? store.daily : store.practice;
  const saved = slot && (kind === 'practice' || slot.date === today) ? slot.state : null;
  game = createGame(p, saved);
  if (kind === 'daily') store.daily = { date: today, state: saveState(game) };
  else store.practice = { idx, state: saveState(game) };
  saveStore();
  sel = 40;
  els.kind.textContent = kind === 'daily' ? 'Daily' : 'Practice';
  els.day.textContent = kind === 'daily' ? shortDate(today) : `#${p.id}`;
  els.day.dataset.date = kind === 'daily' ? today : '';
  els.level.textContent = p.difficulty[0].toUpperCase() + p.difficulty.slice(1);
  els.mode.textContent = kind === 'daily' ? 'Practice' : 'Daily';
  tickAt = performance.now();
  showWin(game.done);
  draw();
}
const openDaily = () => open('daily', dailyIndex(today, puzzles.length));
const openPractice = (fresh) => {
  const prev = store.practice;
  if (!fresh && prev && Number.isInteger(prev.idx) && puzzles[prev.idx] && !prev.state?.done) return open('practice', prev.idx);
  open('practice', practiceIndex(puzzles.length, dailyIndex(today, puzzles.length)));
};

function persist() {
  const st = saveState(game);
  if (mode === 'daily') store.daily = { date: today, state: st };
  else store.practice = { ...store.practice, state: st };
  saveStore();
}

// ---- drawing ----
let px = 0;
let cell = 0;
function size() {
  const wrapW = els.stage.clientWidth;
  const h = els.stage.clientHeight;
  const side = Math.floor(Math.min(wrapW, h));
  const dpr = window.devicePixelRatio || 1;
  els.board.style.width = `${side}px`;
  els.board.style.height = `${side}px`;
  els.board.width = Math.round(side * dpr);
  els.board.height = Math.round(side * dpr);
  px = dpr;
  cell = side / GN;
  draw();
}

function draw() {
  if (!game || !cell) return;
  const ctx = els.board.getContext('2d');
  const B = CONFIG.board;
  const C = (n) => n * px;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, els.board.width, els.board.height);
  ctx.fillStyle = css('--panel');
  ctx.fillRect(0, 0, els.board.width, els.board.height);
  const v = game.values;
  const selD = v[sel];
  const now = performance.now();
  const flashing = now < flash.until;
  for (let i = 0; i < CELLS; i++) {
    const x = colOf(i) * cell, y = rowOf(i) * cell;
    let fill = null;
    if (!game.done && (rowOf(i) === rowOf(sel) || colOf(i) === colOf(sel) || boxOf(i) === boxOf(sel))) fill = css('--peer');
    if (selD && v[i] === selD) fill = css('--same');
    if (!game.done && i === sel) fill = css('--sel');
    if (flashing && flash.cells.has(i)) fill = css('--same');
    if (fill) { ctx.fillStyle = fill; ctx.fillRect(C(x), C(y), C(cell), C(cell)); }
  }
  // grid lines
  ctx.strokeStyle = css('--line');
  ctx.lineWidth = C(B.thinLine);
  ctx.beginPath();
  for (let k = 1; k < GN; k++) {
    if (k % CONFIG.game.box === 0) continue;
    ctx.moveTo(C(k * cell), 0); ctx.lineTo(C(k * cell), C(GN * cell));
    ctx.moveTo(0, C(k * cell)); ctx.lineTo(C(GN * cell), C(k * cell));
  }
  ctx.stroke();
  ctx.strokeStyle = css('--muted');
  ctx.lineWidth = C(B.thickLine);
  ctx.beginPath();
  for (let k = CONFIG.game.box; k < GN; k += CONFIG.game.box) {
    ctx.moveTo(C(k * cell), 0); ctx.lineTo(C(k * cell), C(GN * cell));
    ctx.moveTo(0, C(k * cell)); ctx.lineTo(C(GN * cell), C(k * cell));
  }
  ctx.stroke();
  drawCages(ctx, C);
  // digits and pencil marks
  const bad = store.settings.showMistakes ? mistakes(game) : new Set();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const font = css('--font');
  for (let i = 0; i < CELLS; i++) {
    const cx = (colOf(i) + 0.5) * cell, cy = (rowOf(i) + 0.55) * cell;
    if (v[i]) {
      ctx.fillStyle = bad.has(i) ? css('--wrong') : css('--ink');
      ctx.font = `600 ${C(cell * B.digitFont)}px ${font}`;
      ctx.fillText(String(v[i]), C(cx), C(cy));
    } else if (game.pencil[i]) {
      const ds = [];
      for (let d = 1; d <= GN; d++) if (game.pencil[i] & (1 << d)) ds.push(d);
      ctx.fillStyle = css('--pencil');
      const fs = ds.length > 4 ? B.pencilFont * 0.8 : B.pencilFont;
      ctx.font = `500 ${C(cell * fs)}px ${font}`;
      const lines = ds.length > 5 ? [ds.slice(0, Math.ceil(ds.length / 2)), ds.slice(Math.ceil(ds.length / 2))] : [ds];
      lines.forEach((l, k) => ctx.fillText(l.join(''), C(cx), C(cy + (k - (lines.length - 1) / 2) * cell * fs * 1.1)));
    }
  }
  if (flashing) requestAnimationFrame(draw);
}

function drawCages(ctx, C) {
  const B = CONFIG.board;
  const of = game.cageOf;
  const same = (i, dr, dc) => {
    const r = rowOf(i) + dr, c = colOf(i) + dc;
    return r >= 0 && r < GN && c >= 0 && c < GN && of[r * GN + c] === of[i];
  };
  const ins = cell * B.cageInset;
  ctx.strokeStyle = css('--ink');
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = C(1);
  ctx.setLineDash(B.cageDash.map(C));
  ctx.beginPath();
  const seg = (x1, y1, x2, y2) => { ctx.moveTo(C(x1), C(y1)); ctx.lineTo(C(x2), C(y2)); };
  for (let i = 0; i < CELLS; i++) {
    const x = colOf(i) * cell, y = rowOf(i) * cell, w = cell;
    const up = same(i, -1, 0), dn = same(i, 1, 0), lf = same(i, 0, -1), rt = same(i, 0, 1);
    if (!up) seg(lf ? x : x + ins, y + ins, rt ? x + w : x + w - ins, y + ins);
    if (!dn) seg(lf ? x : x + ins, y + w - ins, rt ? x + w : x + w - ins, y + w - ins);
    if (!lf) seg(x + ins, up ? y : y + ins, x + ins, dn ? y + w : y + w - ins);
    if (!rt) seg(x + w - ins, up ? y : y + ins, x + w - ins, dn ? y + w : y + w - ins);
    // inner corners where the cage turns
    if (up && lf && !same(i, -1, -1)) { seg(x, y + ins, x + ins, y + ins); seg(x + ins, y, x + ins, y + ins); }
    if (up && rt && !same(i, -1, 1)) { seg(x + w - ins, y + ins, x + w, y + ins); seg(x + w - ins, y, x + w - ins, y + ins); }
    if (dn && lf && !same(i, 1, -1)) { seg(x, y + w - ins, x + ins, y + w - ins); seg(x + ins, y + w - ins, x + ins, y + w); }
    if (dn && rt && !same(i, 1, 1)) { seg(x + w - ins, y + w - ins, x + w, y + w - ins); seg(x + w - ins, y + w - ins, x + w - ins, y + w); }
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  // sums in each cage's first cell, on a small panel patch so the dashes don't run through them
  const fs = cell * B.sumFont;
  const selD = game.values[sel];
  ctx.font = `600 ${C(fs)}px ${css('--font')}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const overflow = store.settings.showMistakes;
  game.puzzle.cages.forEach((g) => {
    const i = g.c[0];
    const x = colOf(i) * cell + 3, y = rowOf(i) * cell + 3;
    const t = String(g.s);
    const tw = ctx.measureText(t).width / px;
    const peer = rowOf(i) === rowOf(sel) || colOf(i) === colOf(sel) || boxOf(i) === boxOf(sel);
    ctx.fillStyle = css('--panel');
    ctx.fillRect(C(x - 1), C(y - 1), C(tw + 2), C(fs + 1));
    const tint = game.done ? null : i === sel ? '--sel' : selD && game.values[i] === selD ? '--same' : peer ? '--peer' : null;
    if (tint) { ctx.fillStyle = css(tint); ctx.fillRect(C(x - 1), C(y - 1), C(tw + 2), C(fs + 1)); }
    const full = g.c.every((j) => game.values[j]);
    const sum = g.c.reduce((a, j) => a + game.values[j], 0);
    ctx.fillStyle = overflow && (sum > g.s || (full && sum !== g.s)) ? css('--wrong') : css('--ink');
    ctx.fillText(t, C(x), C(y));
  });
}

// ---- input ----
function act(fn) {
  if (!game || game.done) return;
  const before = game.values.slice();
  if (fn() === false) return;
  // glow any row, column, box or cage the move just completed without repeats
  const done = new Set();
  const groups = [...HOUSES, ...game.puzzle.cages.map((g) => g.c)];
  const dup = duplicateCells(game.values, game.puzzle.cages);
  for (const g of groups) if (g.includes(sel) && g.every((i) => game.values[i]) && !g.every((i) => before[i]) && !g.some((i) => dup.has(i))) g.forEach((i) => done.add(i));
  if (done.size) flash = { cells: done, until: performance.now() + CONFIG.timing.flashMs };
  persist();
  if (game.done) showWin(true);
  draw();
}
const enter = (d) => act(() => input(game, sel, d, pencilMode));
const clear = () => act(() => erase(game, sel));
const back = () => act(() => { const i = undo(game); if (i === null) return false; sel = i; return true; });

els.board.addEventListener('pointerdown', (e) => {
  const r = els.board.getBoundingClientRect();
  const c = Math.floor(((e.clientX - r.left) / r.width) * GN), w = Math.floor(((e.clientY - r.top) / r.height) * GN);
  if (c < 0 || c >= GN || w < 0 || w >= GN) return;
  sel = w * GN + c;
  draw();
});
for (let d = 1; d <= GN; d++) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = String(d);
  b.dataset.digit = String(d);
  b.addEventListener('click', () => enter(d));
  els.pad.append(b);
}
els.undo.addEventListener('click', back);
els.erase.addEventListener('click', clear);
const setPencil = (on) => { pencilMode = on; els.pencil.classList.toggle('on', on); els.pencil.setAttribute('aria-pressed', String(on)); els.pad.classList.toggle('pencil', on); };
els.pencil.addEventListener('click', () => setPencil(!pencilMode));
els.mode.addEventListener('click', () => (mode === 'daily' ? openPractice(false) : openDaily()));
els.again.addEventListener('click', () => openPractice(true));
document.addEventListener('keydown', (e) => {
  if (!els.scrim.hidden || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key;
  if (/^[1-9]$/.test(k) && Number(k) <= GN) enter(Number(k));
  else if (k === 'Backspace' || k === 'Delete' || k === '0') clear();
  else if (k === 'p' || k === 'P') setPencil(!pencilMode);
  else if (k === 'z' || k === 'Z' || k === 'u') back();
  else if (k.startsWith('Arrow')) {
    const r = rowOf(sel), c = colOf(sel);
    const [dr, dc] = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k];
    sel = ((r + dr + GN) % GN) * GN + ((c + dc + GN) % GN);
    draw();
  } else return;
  e.preventDefault();
});

// ---- win and share ----
function currentShare() {
  return shareText({ date: today, difficulty: game.puzzle.difficulty, elapsedMs: game.elapsedMs, slips: game.slips, practice: mode === 'practice' });
}
function showWin(on) {
  els.win.hidden = !on;
  if (!on) return;
  els.winSub.textContent = `${mode === 'daily' ? today : `Practice #${game.puzzle.id}`} · ${game.puzzle.difficulty} · ${formatTime(game.elapsedMs)}`;
  els.shareText.textContent = currentShare().split('\n').slice(2).join('\n');
}
function toast(msg) {
  els.toast.textContent = msg;
  els.toast.hidden = false;
  setTimeout(() => { els.toast.hidden = true; }, CONFIG.timing.toastMs);
}
els.share.addEventListener('click', async () => {
  const text = currentShare();
  // the share sheet where there is one; if it's missing or refused (embedded frames), copy instead
  if (navigator.share) {
    try { await navigator.share({ text }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Could not share'); }
});

// ---- settings sheet ----
const SETTINGS = [
  { key: 'showMistakes', heading: 'Show mistakes', options: [[false, 'Off'], [true, 'On']], note: 'Marks a digit that breaks the solution, a repeat, or a cage over its total.' },
];
function renderSheet() {
  els.sheetBody.replaceChildren(...SETTINGS.map((s) => {
    const row = document.createElement('div');
    row.className = 'set-row';
    row.innerHTML = `<p class="set-label"></p><div class="seg"></div><p class="set-blurb"></p>`;
    row.querySelector('.set-label').textContent = s.heading;
    row.querySelector('.set-blurb').textContent = s.note;
    for (const [val, label] of s.options) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `seg-opt${store.settings[s.key] === val ? ' on' : ''}`;
      b.textContent = label;
      b.addEventListener('click', () => { store.settings[s.key] = val; saveStore(); renderSheet(); draw(); });
      row.querySelector('.seg').append(b);
    }
    return row;
  }));
}
els.gear.addEventListener('click', () => { renderSheet(); els.scrim.hidden = false; });
els.done.addEventListener('click', () => { els.scrim.hidden = true; });
els.scrim.addEventListener('click', (e) => { if (e.target === els.scrim) els.scrim.hidden = true; });

// ---- clock: counts only while the page is visible and the puzzle unsolved; a new local day brings a new daily ----
let lastSave = 0;
function tick() {
  const now = performance.now();
  if (game && !game.done && document.visibilityState === 'visible' && els.scrim.hidden) game.elapsedMs += now - tickAt;
  tickAt = now;
  if (game) els.time.textContent = formatTime(game.elapsedMs);
  if (game && !game.done && now - lastSave > CONFIG.timing.saveEveryMs) { lastSave = now; persist(); }
  if (localDate() !== today) { today = localDate(); if (mode === 'daily') openDaily(); }
}
setInterval(tick, 250);
document.addEventListener('visibilitychange', () => { tickAt = performance.now(); if (game) persist(); });
window.addEventListener('resize', size);

// #p=<id> opens that bank puzzle as practice (also used by the smoke test)
const want = /^#p=(\d+)$/.exec(location.hash);
const wantIdx = want ? puzzles.findIndex((p) => p.id === Number(want[1])) : -1;
if (wantIdx >= 0) open('practice', wantIdx);
else openDaily();
size();
