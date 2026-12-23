// Turns catalog page facts into the site's data: one file per subject, and a small index for search and filters.
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { CATALOG, courseIds, readFacts } from './catalog.mjs';
import { gerGroups } from './ger.mjs';

export const DIR = 'src/data/subjects', INDEX = 'src/data/index.json';
export const SLICES = 7;
/** Which night of the week-long cycle a page belongs to. It depends only on the page ID, so it never moves. */
export const sliceOf = (id) => Number(id) % SLICES;

const OFFERED = { FALL: ['Fall'], SPRING: ['Spring'], SUMMER: ['Summer'], FALLSPRING: ['Fall', 'Spring'], FSS: ['Fall', 'Spring', 'Summer'], IRR: ['Irregular'] };
export const SEASONS = ['Fall', 'Spring', 'Summer', 'Irregular'];

/** The only facts the site keeps about a course. No description. */
export function toCourse(f, id) {
  const usual = f['Course Typically Offered'];
  if (usual && !OFFERED[usual]) throw new Error(`Catalog page ${id} has an unknown usual semester: ${usual}.`);
  const units = [Number(f.Units), Number(f['Credit Hours Max'])].filter(Number.isFinite);
  return {
    id, number: f['Course Number'], title: f['Course Title'],
    credits: units.length ? [Math.min(...units), Math.max(...units)] : null,
    ger: f['Requirement Designation'] || null,
    offered: OFFERED[usual] ?? [],
    consent: !/^no special consent/i.test(f['Add Consent'] || 'No Special Consent'),
    prerequisite: Boolean(f.Prerequisites),
  };
}

const order = (a, b) => a.number.localeCompare(b.number, 'en', { numeric: true }) || a.id.localeCompare(b.id);
/** pages: [{ id, facts }] to { AAS: { code, name, courses } } */
export function bySubject(pages) {
  const out = {};
  for (const { id, facts } of pages) {
    const code = facts['Subject Code'], s = (out[code] ??= { code, names: {}, courses: [] });
    if (facts.Department) s.names[facts.Department] = (s.names[facts.Department] ?? 0) + 1;
    s.courses.push(toCourse(facts, id));
  }
  return Object.fromEntries(Object.keys(out).sort().map((code) => {
    const { names, courses } = out[code];
    return [code, { code, name: Object.entries(names).sort((a, b) => b[1] - a[1])[0]?.[0] ?? code, courses: courses.sort(order) }];
  }));
}

/** Just enough to search and filter every subject. Requirements and seasons are stored as bits. */
export function buildIndex(subjects) {
  const list = Object.values(subjects);
  const groups = [...new Set(list.flatMap((s) => s.courses.flatMap((c) => gerGroups(c.ger))))].sort();
  const bits = (all, some) => some.reduce((n, x) => n | (1 << all.indexOf(x)), 0);
  return { ger: groups, seasons: SEASONS, subjects: list.map((s) => ({
    code: s.code, name: s.name,
    numbers: s.courses.map((c) => c.number), titles: s.courses.map((c) => c.title),
    credits: s.courses.map((c) => (!c.credits ? 0 : c.credits[0] === c.credits[1] ? c.credits[0] : c.credits)),
    ger: s.courses.map((c) => bits(groups, gerGroups(c.ger))), offered: s.courses.map((c) => bits(SEASONS, c.offered)),
  })) };
}

export async function readSubjects() {
  const files = (await readdir(DIR)).filter((f) => f.endsWith('.json')).sort();
  return Object.fromEntries((await Promise.all(files.map(async (f) => JSON.parse(await readFile(`${DIR}/${f}`, 'utf8'))))).map((s) => [s.code, s]));
}
export async function writeSubjects(subjects) {
  await rm(DIR, { recursive: true, force: true });
  await mkdir(DIR, { recursive: true });
  // One course per line keeps changes easy to review.
  for (const s of Object.values(subjects)) await writeFile(`${DIR}/${s.code}.json`, `{"code":${JSON.stringify(s.code)},"name":${JSON.stringify(s.name)},"courses":[\n${s.courses.map((c) => JSON.stringify(c)).join(',\n')}\n]}\n`);
  await writeFile(INDEX, `${JSON.stringify(buildIndex(subjects))}\n`);
}

/** Read tonight's seventh: known pages in that slice, plus any page new to the sitemap. Any error stops everything. */
export async function readSlice(client, subjects, missing, sitemap, slice, log = () => {}) {
  const known = new Set(Object.values(subjects).flatMap((s) => s.courses.map((c) => c.id))), gone = new Set(missing);
  const ids = [...new Set([...known, ...courseIds(sitemap).filter((i) => !gone.has(i))])].filter((i) => sliceOf(i) === slice).sort();
  const pages = [];
  for (const id of ids) { pages.push({ id, facts: readFacts(await client.text(`${CATALOG}/courses/${id}`), id) }); log(client.count, id); }
  return pages;
}

/** Put freshly read pages in place of the stored ones. */
export function applySlice(subjects, pages) {
  const fresh = new Set(pages.map((p) => p.id)), next = {};
  for (const s of Object.values(subjects)) next[s.code] = { ...s, courses: s.courses.filter((c) => !fresh.has(c.id)) };
  for (const s of Object.values(bySubject(pages))) {
    next[s.code] ??= { code: s.code, name: s.name, courses: [] };
    next[s.code].courses = [...next[s.code].courses, ...s.courses].sort(order);
  }
  return Object.fromEntries(Object.keys(next).sort().filter((k) => next[k].courses.length).map((k) => [k, next[k]]));
}

/** The 5% limit applies to the pages read tonight, so a problem in one slice cannot hide among pages nobody looked at. */
export function compareSlice(before, after, pages) {
  const index = (all) => new Map(Object.values(all).flatMap((s) => s.courses.map((c) => [c.id, { code: `${s.code} ${c.number}`, ...c }])));
  const a = index(before), b = index(after), flat = JSON.stringify;
  const changed = pages.map((p) => p.id).filter((id) => flat(a.get(id)) !== flat(b.get(id)));
  const rules = changed.filter((id) => !a.has(id) || a.get(id).code !== b.get(id).code || a.get(id).prerequisite !== b.get(id).prerequisite || a.get(id).consent !== b.get(id).consent);
  const share = pages.length ? changed.length / pages.length : 0, reasons = [];
  if (rules.length) reasons.push(`Outside the CS planner, a prerequisite or consent flag changed, or a course was added or renumbered: ${rules.length}.`);
  if (share > 0.05) reasons.push(`${changed.length} of the ${pages.length} catalog pages read tonight changed (${(share * 100).toFixed(1)}%), over the 5% limit.`);
  const details = changed.map((id) => {
    const x = a.get(id), y = b.get(id);
    return `- **${y.code}** ${x ? Object.keys(y).filter((k) => flat(x[k]) !== flat(y[k])).map((k) => `${k}: \`${flat(x[k])}\` to \`${flat(y[k])}\``).join('; ') : `new course: \`${flat(y)}\``} (${CATALOG}/courses/${id})`;
  }).join('\n');
  return { changed, rules, share, reasons, details };
}
