// Which puzzle is today's, and the share text. Pure; the page passes in the local date.
import { CONFIG } from './config.mjs';

// The player's local calendar date as YYYY-MM-DD (not UTC: a puzzle day runs midnight to midnight where you are).
export function localDate(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

// Whole days between two YYYY-MM-DD dates, counted on the calendar (UTC arithmetic on the date only, so DST and the
// machine's time zone never shift it).
export function dayNumber(date, epoch = CONFIG.daily.epoch) {
  const toDays = (s) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) throw new Error(`not a date: ${s}`);
    return Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000;
  };
  return toDays(date) - toDays(epoch);
}

// Index into the bank for a date: the bank in order from the epoch, wrapping round (also for dates before the epoch).
export function dailyIndex(date, bankSize) {
  const n = dayNumber(date);
  return ((n % bankSize) + bankSize) % bankSize;
}

// A random bank puzzle for practice, never today's daily if the config says so.
export function practiceIndex(bankSize, dailyIdx, random = Math.random) {
  if (bankSize < 2 || !CONFIG.daily.practiceAvoidsDaily) return Math.floor(random() * bankSize);
  const k = Math.floor(random() * (bankSize - 1));
  return k >= dailyIdx ? k + 1 : k;
}

// A YYYY-MM-DD date as a short label such as "Dec 11", read in UTC so the viewer's zone can't move it a day.
export function shortDate(date) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function formatTime(ms) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
}

// Wordle-style share text: title, date, difficulty and time, then a 3×3 grid of the boxes (clean or with a slip).
// It never shows a digit or a cage, so it spoils nothing.
export function shareText({ date, difficulty, elapsedMs, slips, practice = false }, cfg = CONFIG.share) {
  const b = CONFIG.game.box;
  const rows = [];
  for (let r = 0; r < b; r++) rows.push(slips.slice(r * b, r * b + b).map((n) => (n ? cfg.slip : cfg.clean)).join(''));
  const head = `${cfg.title} ${practice ? 'practice' : date}`;
  const lines = [head, `${difficulty} · ${formatTime(elapsedMs)}`, ...rows];
  if (cfg.url) lines.push(cfg.url);
  return lines.join('\n');
}
