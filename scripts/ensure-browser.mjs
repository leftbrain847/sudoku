#!/usr/bin/env node
// Before tests: on CI (GitHub sets CI=true), install the headless Chromium the smoke test drives, with its system
// libraries. Locally it does nothing: use a machine that already has Playwright's browser, or run
// `npx playwright install chromium-headless-shell` once yourself.
import { execFileSync } from 'node:child_process';

if (process.env.CI) {
  execFileSync('npx', ['playwright', 'install', '--with-deps', 'chromium-headless-shell'], { stdio: 'inherit' });
}
