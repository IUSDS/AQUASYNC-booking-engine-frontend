import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

/**
 * Where the suites run. The dev server must already be up on E2E_BASE (by
 * default `npm run dev:sample -- --port 5199` — the sample workspace, not the
 * booking service). playwright-core drives an installed
 * Chrome rather than downloading its own — set CHROME_PATH if it lives
 * somewhere else.
 */
export const BASE = process.env.E2E_BASE ?? 'http://localhost:5199'
export const SHOTS = new URL('./.shots/', import.meta.url).pathname.replace(/^\/(\w:)/, '$1')
mkdirSync(SHOTS, { recursive: true })

const CHROME =
  process.env.CHROME_PATH ??
  (process.platform === 'win32'
    ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
    : process.platform === 'darwin'
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : '/usr/bin/google-chrome')

export const browserFor = () => chromium.launch({ executablePath: CHROME })
