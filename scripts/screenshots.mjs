// Takes the launch screenshots from the production build. Usage: npm run build && node scripts/screenshots.mjs
import { chromium } from '@playwright/test';
import { preview } from 'vite';
import { mkdir } from 'node:fs/promises';
await mkdir('docs', { recursive: true });
const server = await preview({ preview: { port: 4188, strictPort: true } });
const browser = await chromium.launch();
const MID = 'done=CS-170.CS-171.MATH-111.CS-253&to=CS-452';
async function shot(name, { width = 1440, height = 900, dark = false, hash = '', act, full = false, clip } = {}) {
  const page = await browser.newPage({ viewport: { width, height }, colorScheme: dark ? 'dark' : 'light', deviceScaleFactor: 1, reducedMotion: 'reduce', hasTouch: width < 500 });
  await page.goto(`http://localhost:4188/#${hash}`);
  await page.evaluate(() => document.fonts.ready);
  if (act) await act(page);
  if (clip) await page.locator(clip).screenshot({ path: `docs/${name}.png` });
  else await page.screenshot({ path: `docs/${name}.png`, fullPage: full });
  await page.close();
}
const draft = async (p) => { await p.getByRole('button', { name: 'Draft my plan' }).click(); await p.locator('#plan').scrollIntoViewIfNeeded(); };
const find = async (p, text = 'CS 253') => { const box = p.getByRole('searchbox', { name: 'Find a course' }); await box.fill(text); await p.locator('.found button').first().waitFor(); await box.press('Enter'); await p.locator('.facts dl').first().waitFor(); };
const list = async (p) => { await p.getByRole('searchbox', { name: 'Find a course' }).fill('film'); await p.locator('.found button').first().waitFor(); };
const PHONE = { width: 390, height: 844 };
await Promise.all([
  shot('board-light', { hash: MID, act: (p) => p.getByRole('button', { name: /^CS 350,/ }).click() }),
  shot('board-dark', { hash: 'done=CS-170.CS-171.MATH-111.CS-253', dark: true }),
  shot('empty', {}), shot('empty-phone', PHONE), shot('search', { act: list }), shot('search-phone', { ...PHONE, act: list }),
  shot('course', { act: (p) => find(p, 'CHEM 202') }), shot('course-phone', { ...PHONE, act: async (p) => { await find(p, 'CHEM 202'); await p.locator('.links').evaluate((e) => e.scrollIntoView({ behavior: 'instant', block: 'center' })); } }),
  shot('unlock', { hash: MID, act: find }), shot('unlock-phone', { width: 390, height: 844, hash: MID, act: find }),
  shot('semester', { hash: MID, act: async (p) => { await p.locator('#next').evaluate((e) => e.scrollIntoView({ behavior: 'instant' })); } }),
  shot('lists', { hash: MID, clip: '#next' }),
  shot('path', { hash: MID, clip: '#path' }),
  shot('plan', { hash: 'done=CS-170.MATH-111', act: draft, clip: '#plan' }),
  shot('plan-warning', { hash: 'done=CS-170.MATH-111', clip: '#plan', act: async (p) => { await draft(p); await p.getByLabel('Move CS 253', { exact: true }).selectOption({ index: 0 }); } }),
  shot('phone', { width: 390, height: 844, hash: MID, full: true, act: draft }),
  shot('phone-details', { width: 390, height: 844, hash: MID, act: async (p) => { await p.getByRole('button', { name: /^CS 350,/ }).click(); } }),
]);
await browser.close();
await server.close();
process.exit(0);
