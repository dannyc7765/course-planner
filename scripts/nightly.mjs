// The nightly data check. Reads the CS and Math catalog pages and one seventh of all the others, then decides: publish or hold.
// Atlas is read only if Emory has permitted it.
//   node scripts/nightly.mjs                    check, and write new data only if it may be published
//   node scripts/nightly.mjs --accept <id>      publish a held change that a person reviewed; <id> is in the issue
//   node scripts/nightly.mjs --dry-run          check and report, write nothing under src/
import { createHash } from 'node:crypto';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { politeClient } from './lib/polite.mjs';
import { CATALOG, fetchCatalog } from './lib/catalog.mjs';
import { fetchAtlas } from './lib/atlas.mjs';
import { applyAtlas, applyCatalog } from './lib/assemble.mjs';
import { compareData } from './lib/gate.mjs';
import { applySlice, compareSlice, readSlice, readSubjects, SLICES, writeSubjects } from './lib/courses.mjs';

const args = process.argv.slice(2), dry = args.includes('--dry-run');
const accept = args.includes('--accept') ? args[args.indexOf('--accept') + 1] : '';
const json = async (f) => JSON.parse(await readFile(f, 'utf8'));
const save = (f, v) => writeFile(f, `${JSON.stringify(v, null, 1)}\n`);
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
// A reviewed change is accepted by its ID, which starts with the slice it came from, so the same pages are read again.
const slice = /^[0-6]-/.test(accept) ? Number(accept[0]) : Math.floor(Date.parse(today) / 86_400_000) % SLICES;
const useAtlas = process.env.ATLAS_ACCESS === 'permitted';

const [data, status, ids, subjects] = await Promise.all(['src/data/courses.json', 'src/data/status.json', 'scripts/catalog-ids.json', 'scripts/subjects.json'].map(json));
const [wideBefore, missing] = await Promise.all([readSubjects(), json('scripts/catalog-missing.json')]);
const client = politeClient({ limit: 1000 }), started = Date.now();
const log = (n, what) => { if (n % 100 === 0) console.log(`${n} requests, last: ${what}`); };
const catalog = await fetchCatalog(client, ids, log);
const next = useAtlas ? applyAtlas(data, await fetchAtlas(client, subjects, data.terms, log), catalog, today) : applyCatalog(data, catalog);

const pages = await readSlice(client, wideBefore, missing, await client.text(`${CATALOG}/sitemap.xml`), slice, log);
const wideAfter = applySlice(wideBefore, pages);

const planner = compareData(data, next), wide = compareSlice(wideBefore, wideAfter, pages);
const reasons = [...planner.reasons, ...wide.reasons];
const result = {
  decision: reasons.length ? 'hold' : 'publish', reasons, details: [planner.details, wide.details].filter(Boolean).join('\n'),
  fingerprint: `${slice}-${createHash('sha256').update(planner.fingerprint + JSON.stringify(pages.map((p) => wideAfter[p.facts['Subject Code']].courses.find((c) => c.id === p.id)))).digest('hex').slice(0, 12)}`,
};
const accepted = result.decision === 'hold' && accept === result.fingerprint;
const decision = accepted ? 'publish' : result.decision;
const minutes = ((Date.now() - started) / 60000).toFixed(1);
console.log(`${client.count} requests in ${minutes} minutes. ${Object.keys(catalog).length} CS and Math pages and ${pages.length} others read (slice ${slice + 1} of ${SLICES}). Atlas ${useAtlas ? 'read' : 'not contacted'}.`);
console.log(`CS and Math: ${planner.changed.length} of ${data.courses.length} records changed, ${planner.rules.length} prerequisites. All subjects: ${wide.changed.length} of ${pages.length} changed, ${wide.rules.length} prerequisite or consent flags. Decision: ${decision}${accepted ? ' (accepted by a reviewer)' : ''}.`);

await mkdir('reports', { recursive: true });
await writeFile('reports/data-review.md', [
  `The nightly check on ${today} found changes that need a person. The live site still shows the old data.`, '', ...result.reasons.map((r) => `- ${r}`), '',
  '### What changed', '', result.details, '',
  '### What to do', '',
  '1. Compare each change with the linked Emory pages.',
  '2. If a CS or Math prerequisite rule itself changed, `src/data/courses.json` and the second copy of the rules in `tests/bruteforce.test.ts` both need updating in a normal pull request. The tests fail until they agree.',
  `3. Otherwise, run the "Nightly data check" workflow by hand and enter \`${result.fingerprint}\` to accept exactly these changes. If Emory's data changes again first, the code stops matching and nothing is published.`, '',
  `Change ID: \`${result.fingerprint}\``, '',
].join('\n'));
if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `decision=${decision}\nfingerprint=${result.fingerprint}\n`);
if (decision === 'publish' && !dry) {
  if (planner.changed.length) await save('src/data/courses.json', next);
  if (wide.changed.length) await writeSubjects(wideAfter);
  await save('src/data/status.json', { ...status, catalogChecked: today, atlasChecked: useAtlas ? today : status.atlasChecked, [`catalog${slice}`]: today });
}
