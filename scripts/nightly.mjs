// The nightly data check. Reads the catalog (and Atlas only if Emory has permitted it), then decides: publish or hold.
//   node scripts/nightly.mjs                    check, and write new data only if it may be published
//   node scripts/nightly.mjs --accept <id>      publish a held change that a person reviewed; <id> is in the issue
//   node scripts/nightly.mjs --dry-run          check and report, write nothing under src/
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { politeClient } from './lib/polite.mjs';
import { fetchCatalog } from './lib/catalog.mjs';
import { fetchAtlas } from './lib/atlas.mjs';
import { applyAtlas, applyCatalog } from './lib/assemble.mjs';
import { compareData } from './lib/gate.mjs';

const args = process.argv.slice(2), dry = args.includes('--dry-run');
const accept = args.includes('--accept') ? args[args.indexOf('--accept') + 1] : '';
const json = async (f) => JSON.parse(await readFile(f, 'utf8'));
const save = (f, v) => writeFile(f, `${JSON.stringify(v, null, 1)}\n`);
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const useAtlas = process.env.ATLAS_ACCESS === 'permitted';

const [data, status, ids, subjects] = await Promise.all(['src/data/courses.json', 'src/data/status.json', 'scripts/catalog-ids.json', 'scripts/subjects.json'].map(json));
const client = politeClient(), started = Date.now();
const log = (n, what) => { if (n % 25 === 0) console.log(`${n} requests, last: ${what}`); };
const catalog = await fetchCatalog(client, ids, log);
const next = useAtlas ? applyAtlas(data, await fetchAtlas(client, subjects, data.terms, log), catalog, today) : applyCatalog(data, catalog);

const result = compareData(data, next);
const accepted = result.decision === 'hold' && accept === result.fingerprint;
const decision = accepted ? 'publish' : result.decision;
const minutes = ((Date.now() - started) / 60000).toFixed(1);
console.log(`${client.count} requests in ${minutes} minutes. ${Object.keys(catalog).length} catalog pages read. Atlas ${useAtlas ? 'read' : 'not contacted'}.`);
console.log(`${result.changed.length} of ${data.courses.length} records changed, ${result.rules.length} prerequisites. Decision: ${decision}${accepted ? ' (accepted by a reviewer)' : ''}.`);

await mkdir('reports', { recursive: true });
await writeFile('reports/data-review.md', [
  `The nightly check on ${today} found changes that need a person. The live site still shows the old data.`, '', ...result.reasons.map((r) => `- ${r}`), '',
  '### What changed', '', result.details, '',
  '### What to do', '',
  '1. Compare each change with the linked Emory pages.',
  '2. If a prerequisite rule itself changed, `src/data/courses.json` and the second copy of the rules in `tests/bruteforce.test.ts` both need updating in a normal pull request. The tests fail until they agree.',
  `3. Otherwise, run the "Nightly data check" workflow by hand and enter \`${result.fingerprint}\` to accept exactly these changes. If Emory's data changes again first, the code stops matching and nothing is published.`, '',
  `Change ID: \`${result.fingerprint}\``, '',
].join('\n'));
if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `decision=${decision}\nfingerprint=${result.fingerprint}\n`);
if (decision === 'publish' && !dry) {
  if (result.changed.length) await save('src/data/courses.json', next);
  await save('src/data/status.json', { catalogChecked: today, atlasChecked: useAtlas ? today : status.atlasChecked });
}
