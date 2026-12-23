// First full read of the Emory College catalog. Slow, one page at a time, and safe to stop and restart:
//   node scripts/catalog-download.mjs
// Every page read is added to private/catalog/pages.jsonl at once, so a restart asks only for what is missing.
// It stops at the first error or block, never retries, and never contacts Atlas.
// One exception, approved by the project owner: a plain 404 means the course was removed since the sitemap was written.
// It is recorded and skipped, unless there are 10 in a row or more than 15% of all pages.
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { politeClient, robotsAllow } from './lib/polite.mjs';
import { CATALOG, courseIds, readFacts } from './lib/catalog.mjs';

const DIR = 'private/catalog', PAGES = `${DIR}/pages.jsonl`, PROGRESS = `${DIR}/progress.json`;
await mkdir(DIR, { recursive: true });
const lines = (await readFile(PAGES, 'utf8').catch(() => '')).split('\n').filter(Boolean).map((l) => JSON.parse(l));
const have = new Set(lines.map((l) => l.id));
const client = politeClient({ limit: 5000 }), started = Date.now();
let missing = 0, inARow = 0;
let ids = [], stopped = null, last = null;
const progress = () => writeFile(PROGRESS, `${JSON.stringify({ total: ids.length, read: ids.filter((i) => have.has(i)).length, missing, left: ids.filter((i) => !have.has(i)).length, last, requestsThisRun: client.count, minutesThisRun: +((Date.now() - started) / 60000).toFixed(1), stopped, at: new Date().toISOString() }, null, 1)}\n`);
try {
  await robotsAllow(client, CATALOG);
  // The sitemap can be months old. When the catalog's own public course list has been saved, read exactly those pages.
  const live = await readFile(`${DIR}/live.json`, 'utf8').then(JSON.parse, () => null);
  ids = live ? live.map(([id]) => id) : courseIds(await client.text(`${CATALOG}/sitemap.xml`));
  const wanted = new Set(ids);
  missing = lines.filter((l) => l.facts === null && wanted.has(l.id)).length;
  for (const id of ids) {
    if (have.has(id)) continue;
    last = id;
    const html = await client.text(`${CATALOG}/courses/${id}`, { missingOk: true });
    await appendFile(PAGES, `${JSON.stringify({ id, read: new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), facts: html === null ? null : readFacts(html, id) })}\n`);
    have.add(id);
    if (html === null) { missing++; inARow++; } else inARow = 0;
    if (inARow >= 10 || missing > ids.length * 0.15) throw new Error(`Stopped. Too many missing pages: ${missing} in all, ${inARow} in a row.`);
    if (have.size % 25 === 0) await progress();
  }
} catch (error) { stopped = error.message; process.exitCode = 1; }
await progress();
console.log(stopped ?? 'Finished.', await readFile(PROGRESS, 'utf8'));
