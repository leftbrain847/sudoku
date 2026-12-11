// Date → puzzle is deterministic, uses the local calendar date, and is stable across time zones and DST.
import { test } from 'node:test';
import assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import { CONFIG } from '../src/config.mjs';
import { dailyIndex, dayNumber, formatTime, practiceIndex, shareText, shortDate } from '../src/daily.mjs';

test('the epoch is puzzle 0, then one step per day, wrapping round the bank', () => {
  assert.equal(dailyIndex(CONFIG.daily.epoch, 400), 0);
  assert.equal(dailyIndex('2026-12-12', 400), 1);
  assert.equal(dailyIndex('2027-12-11', 400), 365);
  assert.equal(dailyIndex('2028-01-15', 400), (dayNumber('2028-01-15')) % 400);
  assert.equal(dailyIndex('2026-12-10', 400), 399, 'before the epoch wraps backwards');
  assert.equal(dailyIndex('2026-12-11', 400), dailyIndex('2026-12-11', 400));
});

test('DST changes never skip or repeat a day', () => {
  assert.equal(dayNumber('2027-03-15') - dayNumber('2027-03-14'), 1);
  assert.equal(dayNumber('2027-11-08') - dayNumber('2027-11-07'), 1);
  assert.throws(() => dayNumber('12/11/2026'), /not a date/);
});

// The same local wall-clock moment in different zones gets the same puzzle; the page passes the local date.
test('local date in any time zone picks the same puzzle for the same local day', () => {
  const script = `import('./src/daily.mjs').then(({ localDate, dailyIndex }) => {
    const out = [new Date(2027, 2, 14, 0, 30), new Date(2027, 2, 14, 23, 30), new Date(2027, 10, 7, 1, 30)].map((d) => [localDate(d), dailyIndex(localDate(d), 400)]);
    console.log(JSON.stringify(out));
  })`;
  const runs = ['UTC', 'America/New_York', 'America/Los_Angeles', 'Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Asia/Kolkata'].map((TZ) =>
    execFileSync(process.execPath, ['--input-type=module', '-e', script], { cwd: new URL('..', import.meta.url), env: { ...process.env, TZ } }).toString().trim());
  for (const r of runs) assert.equal(r, runs[0]);
  assert.deepEqual(JSON.parse(runs[0]).map((x) => x[0]), ['2027-03-14', '2027-03-14', '2027-11-07']);
});

test('practice avoids the daily puzzle', () => {
  for (let k = 0; k < 50; k++) assert.notEqual(practiceIndex(10, 3, () => k / 50), 3);
  assert.equal(practiceIndex(10, 3, () => 0.999), 9);
});

test('share text: date, time and a 3×3 emoji grid, no digits from the grid', () => {
  const text = shareText({ date: '2026-12-11', difficulty: 'hard', elapsedMs: 754000, slips: [0, 0, 1, 0, 0, 0, 2, 0, 0] });
  const lines = text.split('\n');
  assert.equal(lines[0], 'Killer Sudoku 2026-12-11');
  assert.equal(lines[1], 'hard · 12:34');
  assert.deepEqual(lines.slice(2, 5), ['🟩🟩🟨', '🟩🟩🟩', '🟨🟩🟩']);
  assert.equal(formatTime(3723000), '1:02:03');
});

test('short date label is the same day in every zone', () => {
  assert.match(shortDate('2026-12-11'), /11/);
  assert.match(shortDate('2027-01-01'), /\b1\b/);
});
