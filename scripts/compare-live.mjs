// Compares random stored courses with their live catalog pages, field by field.
//   node scripts/compare-live.mjs [how many = 50] [seed]
// Pages are read a second way: a real browser engine parses the page (no scripts run, nothing else is requested),
// and the meaning of each field is written out again here. So a mistake in scripts/lib/catalog.mjs shows up as a mismatch.
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { politeClient, robotsAllow } from './lib/polite.mjs';
import { readSubjects } from './lib/courses.mjs';

const many = Number(process.argv[2] ?? 50), seed = Number(process.argv[3] ?? Date.now() % 1e6), SITE = 'https://college.catalog.emory.edu';
let state = seed || 1;
const random = () => { state = (state * 48271) % 2147483647; return state / 2147483647; };
const pool = Object.values(await readSubjects()).flatMap((s) => s.courses.map((c) => ({ ...c, subject: s.code })));
const chosen = [];
while (chosen.length < Math.min(many, pool.length)) chosen.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);

const browser = await chromium.launch();
const context = await browser.newContext({ javaScriptEnabled: false });
await context.route('**/*', (route) => route.abort());
const page = await context.newPage();
async function readAgain(html) {
  await page.setContent(html, { waitUntil: 'commit' });
  const rows = await page.locator('.field-component').evaluateAll((all) => all.map((el) => [el.querySelector('.field-label')?.textContent.trim(), el.querySelector('.field-value')?.textContent.trim().replace(/\s+/g, ' ')]));
  const f = new Map(rows), low = Number(f.get('Units')), high = Number(f.get('Credit Hours Max'));
  const when = f.get('Course Typically Offered') ?? '';
  return {
    code: `${f.get('Subject Code')} ${f.get('Course Number')}`, title: f.get('Course Title'),
    credits: Number.isFinite(low + high) ? `${low} to ${high}` : 'unreadable', GER: f.get('Requirement Designation') || 'none',
    semesters: { '': 'none', FALL: 'Fall', SPRING: 'Spring', SUMMER: 'Summer', FALLSPRING: 'Fall Spring', FSS: 'Fall Spring Summer', IRR: 'Irregular' }[when] ?? `unknown (${when})`,
    consent: (f.get('Add Consent') ?? 'No Special Consent Required') === 'No Special Consent Required' ? 'no' : 'yes',
    prerequisite: f.get('Prerequisites') ? 'yes' : 'no',
  };
}
const client = politeClient();
await robotsAllow(client, SITE);
const mismatches = [];
let fields = 0;
for (const c of chosen) {
  const live = await readAgain(await client.text(`${SITE}/courses/${c.id}`));
  const ours = {
    code: `${c.subject} ${c.number}`, title: c.title, credits: c.credits ? c.credits.join(' to ') : 'none', GER: c.ger ?? 'none',
    semesters: c.offered.join(' ') || 'none', consent: c.consent ? 'yes' : 'no', prerequisite: c.prerequisite ? 'yes' : 'no',
  };
  for (const k of Object.keys(live)) { fields++; if (live[k] !== ours[k]) mismatches.push({ course: ours.code, page: c.id, field: k, site: ours[k], live: live[k] }); }
}
await browser.close();
const result = { courses: chosen.length, subjects: new Set(chosen.map((c) => c.subject)).size, fields, mismatches: mismatches.length, seed, date: new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), list: mismatches, checked: chosen.map((c) => `${c.subject} ${c.number}`) };
await mkdir('reports', { recursive: true });
await writeFile('reports/compare-live.json', `${JSON.stringify(result, null, 1)}\n`);
console.log(`${result.courses} random courses in ${result.subjects} subjects, ${fields} fields compared, ${mismatches.length} mismatches (seed ${seed}).`);
for (const m of mismatches) console.log(`- ${m.course} (${m.page}) ${m.field}: site "${m.site}", live "${m.live}"`);
