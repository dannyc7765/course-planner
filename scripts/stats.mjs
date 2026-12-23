// Prints every number used in the README. Run after: npm test, npm run test:mutants, npm run test:e2e, npm run build
import { readFile, readdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { readSubjects } from './lib/courses.mjs';
import { extname } from 'node:path';
const json = async (f) => JSON.parse(await readFile(f, 'utf8'));
const { courses } = await json('src/data/courses.json'), status = await json('src/data/status.json');
const n = (f) => courses.filter(f).length;
const index = await json('src/data/index.json'), titles = index.subjects.flatMap((s) => s.titles);
const subjectFiles = await readSubjects();
const compare = await json('reports/compare-live.json');
const [brute, bugs, e2e] = await Promise.all(['reports/bruteforce.json', 'reports/planted-bugs.json', 'reports/e2e.json'].map(json));
const files = await readdir('dist/assets'), html = await readFile('dist/index.html', 'utf8');
const chunk = (await Promise.all(files.filter((f) => f.endsWith('.js') && !html.includes(f)).map(async (f) => [f, gzipSync(await readFile(`dist/assets/${f}`)).length]))).sort((a, b) => b[1] - a[1]);
const js = gzipSync(await readFile(`dist/assets/${files.find((f) => (f.startsWith('index-') && f.endsWith('.js') && html.includes(f)))}`)).length;

// Serve the build compressed, as static hosts do.
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname, file = path === '/' ? '/index.html' : path;
  const type = TYPES[extname(file)];
  const body = type && !file.includes('..') ? await readFile(`dist${file}`).catch(() => null) : null;
  if (!body) return res.writeHead(404).end();
  if (type === 'font/woff2') return res.writeHead(200, { 'content-type': type }).end(body);
  res.writeHead(200, { 'content-type': type, 'content-encoding': 'gzip' }).end(gzipSync(body));
}).listen(4190);
const browser = await chromium.launch();
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
async function load(slow) {
  const page = await browser.newPage();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  if (slow) { // Lighthouse's mobile profile: slow 4G and a 4x slower processor
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
  await page.goto('http://localhost:4190/', { waitUntil: 'load' });
  await page.locator('.node').first().waitFor();
  const ms = await page.evaluate(() => performance.getEntriesByName('first-contentful-paint')[0].startTime);
  const usable = await page.evaluate(() => performance.now());
  // Search is ready when the index has arrived and the subject filter is filled.
  await page.waitForFunction(() => document.querySelectorAll('#search select')[0]?.options.length > 1);
  const search = await page.evaluate(() => performance.now());
  await page.close();
  return [ms, usable, search];
}
const many = async (slow) => { const out = []; for (let i = 0; i < 7; i++) out.push(await load(slow)); return [0, 1, 2].map((k) => Math.round(median(out.map((o) => o[k])))); };
const fast = await many(false), slow = await many(true);
const page = await browser.newPage();
await page.goto('http://localhost:4190/');
// Time from the click until the updated page has been painted.
const clicks = [];
for (let i = 0; i < 21; i++) clicks.push(await page.evaluate(() => new Promise((done) => {
  const t = performance.now();
  document.querySelector('[role=checkbox][aria-label^="CS 170"]').click();
  requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = () => done(performance.now() - t); c.port2.postMessage(0); });
})));
await browser.close(); server.close();

console.table({
  'Catalog courses': titles.length, 'Subjects': index.subjects.length, 'Tracked CS and Math records': courses.length, 'CS courses in the catalog': n((c) => c.kind === 'cs' && c.catalog),
  'Records with a readable official rule': n((c) => !c.check), 'Marked check with your advisor': n((c) => c.check), 'CS and Math records with a catalog page': n((c) => c.catalog), 'Catalog checked': status.catalogChecked, 'Atlas read': status.atlasChecked,
  'Random courses compared with live pages': compare.courses, 'Fields compared': compare.fields, 'Field mismatches': compare.mismatches,
  'Catalog entries with a prerequisite': Object.values(subjectFiles).flatMap((x) => x.courses).filter((c) => c.prerequisite).length, 'Catalog entries with no usual semester': Object.values(subjectFiles).flatMap((x) => x.courses).filter((c) => !c.offered.length).length,
  'Random histories compared': brute.histories, 'Course states compared': brute.courseStates, 'Missing-requirement checks': brute.missingChecks, 'Disagreements': brute.disagreements,
  'Planted bugs caught': `${bugs.caught} of ${bugs.planted}`,
  'Browser tests passed': e2e.stats.expected, 'Browser tests failed': e2e.stats.unexpected, 'Browser tests skipped': e2e.stats.skipped,
  'Search index, gzipped (kB)': (chunk.find(([f]) => /^(data|index)-/.test(f))[1] / 1000).toFixed(1), 'Largest subject file, gzipped (kB)': (chunk.find(([f]) => !/^(data|index)-/.test(f))[1] / 1000).toFixed(1),
  'JavaScript, gzipped (kB)': (js / 1000).toFixed(1), 'First paint, this computer (ms)': fast[0], 'Board usable, this computer (ms)': fast[1], 'First paint, slow 4G + 4x slower CPU (ms)': slow[0], 'Board usable, slow 4G + 4x slower CPU (ms)': slow[1], 'Search ready, this computer (ms)': fast[2], 'Search ready, slow 4G + 4x slower CPU (ms)': slow[2], 'Click to updated page (ms, median)': median(clicks).toFixed(1),
});
process.exit(0);
