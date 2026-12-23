// Builds src/data/subjects/ and src/data/index.json from the pages saved by catalog-download.mjs.
import { readFile, writeFile } from 'node:fs/promises';
import { courseIds } from './lib/catalog.mjs';
import { bySubject, writeSubjects } from './lib/courses.mjs';
import { gerGroups } from './lib/ger.mjs';
const pages = (await readFile('private/catalog/pages.jsonl', 'utf8')).split('\n').filter(Boolean).map((l) => JSON.parse(l));
const live = pages.filter((p) => p.facts), subjects = bySubject(live);
await writeSubjects(subjects);
// Sitemap pages that the catalog's current list no longer has, so the nightly check does not ask for them again.
const listed = new Set(JSON.parse(await readFile('private/catalog/live.json', 'utf8')).map(([id]) => id));
const sitemap = courseIds(await readFile('private/catalog/sitemap.xml', 'utf8')), removed = sitemap.filter((id) => !listed.has(id));
await writeFile('scripts/catalog-missing.json', `${JSON.stringify(removed.sort())}\n`);
const all = Object.values(subjects).flatMap((s) => s.courses), unknown = [...new Set(all.map((c) => c.ger).filter((g) => g && !gerGroups(g).length))];
console.log(`${all.length} courses in ${Object.keys(subjects).length} subjects. ${listed.size} on the catalog's list, ${[...listed].filter((id) => !live.some((p) => p.id === id)).length} of them not read. ${removed.length} old sitemap pages left out, ${[...listed].filter((id) => !sitemap.includes(id)).length} listed pages are not in the sitemap.`, unknown.length ? `GER labels without a filter: ${unknown.join(' | ')}` : '');
