#!/usr/bin/env node
// Build Killer Sudoku as one self-contained page: dist/killer-sudoku.html (tokens, CSS, bank and JS inlined; nothing fetched).
//   node scripts/build.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CONFIG } from '../src/config.mjs';

export const BUILD = { src: 'src', out: 'dist/killer-sudoku.html', modules: ['config.mjs', 'killer.mjs', 'engine.mjs', 'daily.mjs', 'ui.mjs'] };

// Turns the ES modules into one classic script: drops local imports and `export` keywords, wraps it in a scope.
export function bundle(sources, prelude = '') {
  const body = sources
    .map((s) => s.replace(/^import\s[^;]+from\s+['"]\.\/[^'"]+['"];?\s*$/gm, '').replace(/^export\s+(?=(const|function|let|class)\b)/gm, ''))
    .join('\n');
  return `(() => {\n'use strict';\n${prelude}\n${body}\n})();`;
}

// CONFIG.tokens → :root custom properties, light by default and dark under prefers-color-scheme.
export function tokensCss(t = CONFIG.tokens, timing = CONFIG.timing) {
  const kebab = (k) => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  const colours = (o) => Object.entries(o).map(([k, v]) => `  --${kebab(k)}: ${v};`).join('\n');
  const shared = [
    `  --font: ${t.font};`, `  --radius: ${t.radius};`, `  --button-radius: ${t.buttonRadius};`, `  --sheet-radius: ${t.sheetRadius};`,
    `  --max-width: ${t.maxWidth};`, `  --pad: ${t.pad};`, `  --gap: ${t.gap};`, `  --plastic: ${t.plastic};`, `  --press-scale: ${t.pressScale};`,
    `  --press-ms: ${timing.pressMs}ms;`, ...Object.entries(t.type).map(([k, v]) => `  --t-${kebab(k)}: ${v};`),
  ].join('\n');
  // the system theme by default; a host page may force one with data-theme on <html> (as block_drop allows)
  return `:root {\n${shared}\n${colours(t.light)}\n}\n@media (prefers-color-scheme: dark) {\n  :root:not([data-theme=light]) {\n${colours(t.dark)}\n  }\n}\n`
    + `:root[data-theme=dark] {\n${colours(t.dark)}\n}\n:root[data-theme=light] { color-scheme: light; }\n:root[data-theme=dark] { color-scheme: dark; }`;
}

export function build(root) {
  const src = (f) => readFileSync(join(root, BUILD.src, f), 'utf8');
  const bank = JSON.parse(readFileSync(join(root, CONFIG.bank.file), 'utf8'));
  const script = bundle(BUILD.modules.map(src), `const BANK = ${JSON.stringify({ puzzles: bank.puzzles })};`);
  if (script.includes('</script')) throw new Error('script text contains </script');
  const html = src('page.html')
    .replace('/*TOKENS*/', () => tokensCss())
    .replace('/*STYLE*/', () => src('style.css').trim())
    .replace('/*SCRIPT*/', () => script);
  const out = join(root, BUILD.out);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  console.log(`built: ${build(root)}`);
}
