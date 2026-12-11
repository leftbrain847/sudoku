// Every tunable setting for Killer Sudoku lives here: grid, bank generation, difficulty, look, timings, storage.
// Logic modules read this object; change values here, not in the code.
export const CONFIG = {
  game: {
    name: 'Killer Sudoku',
    size: 9, // grid is size × size; boxes are box × box
    box: 3,
    showMistakesDefault: false, // mark wrong entries only when the player turns this on
    undoLimit: 500, // oldest undo steps drop off past this
  },

  bank: {
    file: 'puzzles.json',
    count: 400, // puzzles in the bank (365+ so a year of dailies never repeats)
    seed: 20261211, // generation is deterministic for a given seed
    cageMin: 1, // smallest cage size
    cageMax: 5, // largest cage size
    maxRepairs: 40, // cage splits tried to make a puzzle unique before it is thrown away
    // Share of the bank per difficulty (must sum to 1), and the cage-size weights the generator draws from when
    // aiming at each one: smaller cages make easier puzzles, bigger cages need more advanced steps.
    mix: { easy: 0.35, medium: 0.35, hard: 0.3 },
    sizeWeights: {
      easy: { 1: 1, 2: 5, 3: 4, 4: 2, 5: 1 },
      medium: { 1: 0, 2: 4, 3: 5, 4: 3, 5: 2 },
      hard: { 1: 0, 2: 3, 3: 5, 4: 4, 5: 3 },
    },
    maxAttempts: 200000, // stop generating after this many grids, whatever is still missing
  },

  // The human-style grader. Each technique has a tier; a puzzle's rating is the hardest tier it needed.
  grader: {
    techniques: [
      { id: 'single', tier: 1 }, // naked and hidden singles
      { id: 'cageCombo', tier: 1 }, // drop digits no valid cage-sum combination allows
      { id: 'cageConfine', tier: 2 }, // a digit the cage must hold, confined to one row/col/box, leaves that house
      { id: 'rule45', tier: 2 }, // 45 rule innies/outies on one row, column or box
      { id: 'rule45Multi', tier: 3 }, // 45 rule on 2–3 adjacent rows or columns, or a row of boxes
    ],
    difficulty: { 1: 'easy', 2: 'medium', 3: 'hard' }, // tier → label
    maxInnieCells: 4, // 45 rule only looks at innie/outie groups this small
    multiSpans: [2, 3], // adjacent rows/columns per multi-house region
  },

  daily: {
    epoch: '2026-12-11', // day 0 of the daily rotation (local date)
    practiceAvoidsDaily: true, // practice never serves today's daily puzzle
  },

  share: {
    title: 'Killer Sudoku',
    clean: '🟩', // a 3×3 box with no wrong entries
    slip: '🟨', // a box where a wrong digit was entered at least once
    url: '', // optional link added under the share text
  },

  timing: {
    flashMs: 160, // completed row/column/box/cage glow (block_drop clearFlashMs)
    pressMs: 120, // button press motion (block_drop knob transition)
    toastMs: 1600, // "Copied" note
    saveEveryMs: 1000, // timer save cadence
  },

  storage: {
    key: 'killer-sudoku.v1', // progress and settings, one JSON blob
  },

  // Design tokens copied from block_drop's snapshots/2026-12-10 - Block Drop.html (its src/style.css and
  // src/ui.mjs). The page build writes these into :root CSS variables, so they are the only source of the look.
  tokens: {
    font: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    light: {
      bg: '#f4f3f0', panel: '#ffffff', ink: '#1d1d1f', muted: '#8a8780', line: '#e4e2dc', grid: '#efeee9', accent: '#2f2f33',
      // highlights reuse block_drop's muted piece tones (blue, sand, red)
      peer: 'rgba(111,127,153,.10)', same: 'rgba(176,146,95,.22)', sel: 'rgba(111,127,153,.28)', wrong: '#ad7666', pencil: '#6f7f99',
    },
    dark: {
      bg: '#121214', panel: '#1a1a1d', ink: '#ececec', muted: '#7d7d84', line: '#2a2a2f', grid: '#202024', accent: '#ececec',
      peer: 'rgba(127,144,171,.12)', same: 'rgba(192,159,108,.22)', sel: 'rgba(127,144,171,.30)', wrong: '#bd8676', pencil: '#7f90ab',
    },
    radius: '14px', // cards and board (block_drop --radius)
    buttonRadius: '10px', // buttons (block_drop)
    sheetRadius: '20px', // bottom sheet (block_drop)
    maxWidth: '440px', // app column (block_drop .app)
    pad: '16px', // side padding (block_drop .app)
    gap: '10px', // vertical rhythm (block_drop .app gap)
    type: { title: '17px', label: '11px', stat: '18px', body: '14px', small: '12px', overlay: '22px', sheet: '18px' },
    plastic: 'linear-gradient(180deg, rgba(255,255,255,.14), rgba(255,255,255,0) 45%, rgba(0,0,0,.12))',
    pressScale: 0.97, // button:active scale (block_drop)
  },

  board: {
    thickLine: 2, // px, box borders
    thinLine: 1, // px, cell borders
    cageInset: 0.12, // cage outline inset, as a share of the cell
    cageDash: [3, 3], // dashed cage outline
    sumFont: 0.22, // cage sum size, share of the cell
    digitFont: 0.58,
    pencilFont: 0.22,
  },
};
