# Killer Sudoku

A daily Killer Sudoku for phone and browser: one self-contained page, the same puzzle for everyone each local day, plus practice puzzles. Tap a cell and a digit; pencil marks, undo, erase, optional mistake marking, and a spoiler-free share grid when you finish.

## Run
```
node scripts/build.mjs        # writes dist/killer-sudoku.html; open it in a browser
node scripts/gen-bank.mjs     # optional: rebuild puzzles.json from CONFIG.bank (about 6 minutes)
```
Node 20+. No runtime dependencies. Every setting (grid, cage sizes, bank size and difficulty mix, grader tiers, colours, timings) is `CONFIG` in `src/config.mjs`.

## Test
```
npm install                   # Playwright, for the headless smoke test
npm test                      # on CI it first installs headless Chromium (scripts/ensure-browser.mjs)
```
Covers every bank puzzle (unique solution by backtracking, human-style grader solves it, rating matches), the date → puzzle mapping across time zones, the rules engine and undo stack, and a headless play-through to the win screen.

## Deployed
- Live: the public sprint site after the nightly index refresh (`2026-12-11-killer-sudoku.html` on J's sprint site)
- Day snapshot: `snapshots/2026-12-11 - Killer Sudoku.html` (public) (frozen; never edited)
- Living version: `live/Killer Sudoku.html` (updated by every later change)

## Ship a sprint day
Set `project` in `sprint.config.json`, then freeze the day's page:
```
node scripts/snapshot.mjs <page.html>            # private
node scripts/snapshot.mjs <page.html> --public   # opts in to the public sprint site
```
Commit `snapshots/` to `main` (via PR). The index's nightly refresh logs the day automatically; public pages still have to pass its UAT and secret scan.

After the day, changes refresh the living version instead (never a new snapshot):
```
node scripts/snapshot.mjs <page.html> --live    # live/<Project>.html; the homepage tile opens it
```
