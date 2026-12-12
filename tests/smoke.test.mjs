// End to end: build the page from a clean tree, check it is one self-contained file, then play it in headless
// Chromium: open a known bank puzzle, use pencil, erase and undo, fill the grid and reach the win screen.
import { test } from 'node:test';
import assert from 'node:assert';
import { cpSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { chromium } from 'playwright';
import { build } from '../scripts/build.mjs';
import { CONFIG } from '../src/config.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const bank = JSON.parse(readFileSync(join(ROOT, CONFIG.bank.file), 'utf8'));

function freshBuild() {
  const root = mkdtempSync(join(tmpdir(), 'ks-'));
  for (const d of ['src', 'scripts']) cpSync(join(ROOT, d), join(root, d), { recursive: true });
  cpSync(join(ROOT, CONFIG.bank.file), join(root, CONFIG.bank.file));
  return build(root);
}

test('build makes one self-contained page', () => {
  const html = readFileSync(freshBuild(), 'utf8');
  assert.match(html, /<title>Killer Sudoku<\/title>/);
  assert.ok(!/\/\*(STYLE|SCRIPT|TOKENS)\*\//.test(html));
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+href=|@import|url\(\s*['"]?https?:|fetch\(|XMLHttpRequest/i, 'nothing fetched from elsewhere');
  assert.doesNotMatch(html, /^\s*(import|export)\s/m, 'modules were bundled');
  assert.doesNotMatch(html, /sprint-public/i);
  assert.match(html, new RegExp(`--bg: ${CONFIG.tokens.light.bg}`), 'tokens come from CONFIG');
  assert.match(html, /:root\[data-theme=dark\] \{\n  --bg: /, 'a host can force the dark theme');
  new vm.Script(html.match(/<script>([\s\S]*)<\/script>/)[1]); // parses
});

test('headless: solve a known puzzle to the win screen', async () => {
  const page = pathToFileURL(freshBuild()).href;
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
    const tab = await ctx.newPage();
    const errors = [];
    tab.on('pageerror', (e) => errors.push(String(e)));
    tab.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    // the daily loads first
    await tab.goto(page);
    await tab.waitForFunction(() => /^\d{4}-\d{2}-\d{2}$/.test(document.getElementById('day').dataset.date));

    const p = bank.puzzles[0];
    await tab.goto(`${page}#p=${p.id}`);
    await tab.reload();
    await tab.waitForFunction((id) => document.getElementById('day').textContent === `#${id}`, p.id);
    const box = await tab.locator('#board').boundingBox();
    const tapCell = (i) => tab.mouse.click(box.x + ((i % 9) + 0.5) * (box.width / 9), box.y + (Math.floor(i / 9) + 0.5) * (box.height / 9));
    const digit = (d) => tab.click(`#pad button[data-digit="${d}"]`);

    // pencil a mark, enter a wrong digit, erase it, undo the erase, then fix it
    await tapCell(0);
    await tab.click('#pencil');
    await digit(1);
    await tab.click('#pencil');
    const wrong = (Number(p.solution[0]) % 9) + 1;
    await digit(wrong);
    await tab.click('#erase');
    await tab.click('#undo');
    const saved = await tab.evaluate((key) => JSON.parse(localStorage.getItem(key)).practice.state.values[0], CONFIG.storage.key);
    assert.equal(saved, wrong, 'undo brought the digit back and progress was saved');

    for (let i = 0; i < 81; i++) {
      await tapCell(i);
      await digit(Number(p.solution[i]));
    }
    await tab.waitForSelector('#win:not([hidden])', { timeout: 5000 });
    const share = await tab.textContent('#share-text');
    assert.match(share, /^[🟩🟨\n]+$/u, 'share grid shows only emoji');
    assert.ok(share.includes('🟨'), 'the wrong entry shows as a slip in box 1');
    assert.deepEqual(errors, []);

    // reload keeps the solved state
    await tab.reload();
    await tab.waitForSelector('#win:not([hidden])', { timeout: 5000 });
  } finally {
    await browser.close();
  }
});
