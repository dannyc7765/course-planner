// Builds src/data/courses.json from Emory's Course Atlas and College Catalog.
//   npm run data:build   fetch live and write the file
//   npm run data:check   fetch live and report any difference, without writing
//   --cached             reuse the last download in private/raw (git-ignored)
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { parseRule, coursesIn } from '../src/lib/rule.ts';

const args = new Set(process.argv.slice(2));
const UA = 'Mozilla/5.0 (compatible; course-research)';
const TERMS = { 5271: 'Spring 2027', 5269: 'Fall 2026', 5261: 'Spring 2026', 5259: 'Fall 2025', 5251: 'Spring 2025', 5249: 'Fall 2024' };
const ORDER = ['5271', '5269', '5261', '5259', '5251', '5249'];
const OUT = 'src/data/courses.json';
const RAW = 'private/raw.json';
const catalogIds = JSON.parse(await readFile('scripts/catalog-ids.json', 'utf8'));

// Undergraduate courses to describe in full. Everything else that a rule names is added as a stub.
const WANT = {
  CS: () => true,
  MATH: (n) => /^(111|112Z?|170|210|211|212|221|250|275|276|315|321|346|347|351|361|362)$/.test(n),
  CS_OX: (n) => /^(170|171|224|253)$/.test(n),
  MATH_OX: (n) => /^(111|112|210|211|212|221|250)$/.test(n),
  ECON: (n) => n === '320', PHYS: (n) => n === '220', QTM: (n) => n === '100', QTM_OX: (n) => n === '100',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function atlas(route, body) {
  const res = await fetch(`https://atlas.emory.edu/api/?page=fose&route=${route}`, {
    method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Atlas ${route}: ${res.status}`);
  await sleep(120);
  return res.json();
}
const strip = (s) => (s ?? '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

async function download() {
  const seen = {}, latest = {};
  await Promise.all(Object.keys(WANT).map(async (subject) => {
    for (const term of ORDER) {
      const { results } = await atlas('search', { other: { srcdb: term }, criteria: [{ field: 'subject', value: subject }] });
      for (const r of results) {
        const [s, n] = r.code.split(' ');
        if (r.isCancelled || s !== subject || parseInt(n) >= 500 || !WANT[subject](n)) continue;
        (seen[r.code] ??= new Set()).add(term);
        latest[r.code] ??= r;
      }
    }
  }));
  const records = {};
  const queue = Object.values(latest);
  const catalogQueue = Object.entries(catalogIds);
  const catalog = {};
  await Promise.all([
    ...[1, 2, 3].map(async () => {
      for (let r; (r = queue.pop());) {
        const d = await atlas('details', { group: `code:${r.code}`, key: `crn:${r.crn}`, srcdb: r.srcdb, matched: `crn:${r.crn}` });
        if (d.code !== r.code) throw new Error(`Atlas returned ${d.code} for ${r.code}`);
        records[r.code] = {
          title: strip(d.title), hours: strip(d.hours_html), rule: strip(d.registration_restrictions),
          consent: strip(d.consent_required), notesMentionPrereq: /prereq/i.test(d.clssnotes ?? ''),
          term: r.srcdb, terms: ORDER.filter((t) => seen[r.code].has(t)),
        };
      }
    }),
    ...[1, 2, 3].map(async () => {
      for (let e; (e = catalogQueue.pop());) {
        const html = await (await fetch(`https://college.catalog.emory.edu/courses/${e[1]}`, { headers: { 'User-Agent': UA } })).text();
        const f = Object.fromEntries([...html.matchAll(/<h3 class="field-label">(.*?)<\/h3><div class="field-value">(.*?)<\/div>/gs)].map((m) => [strip(m[1]), strip(m[2])]));
        if (`${f['Subject Code']} ${f['Course Number']}` !== e[0]) throw new Error(`Catalog page ${e[1]} is not ${e[0]}`);
        catalog[e[0]] = { title: f['Course Title'], hours: f['Credit Hours Max'], group: f['Prerequisites'] ?? null, consent: f['Add Consent'] ?? '' };
        await sleep(120);
      }
    }),
  ]);
  return { checked: new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), records, catalog };
}

function assemble({ checked, records, catalog }) {
  const courses = {};
  const codes = new Set([...Object.keys(records), ...Object.keys(catalog)]);
  const add = (code) => {
    const [subject, number] = code.split(' ');
    const a = records[code], c = catalog[code];
    const kind = subject.endsWith('_OX') ? 'oxford' : subject === 'CS' ? 'cs' : subject === 'MATH' ? 'math' : 'other';
    const hours = (a?.hours || c?.hours || '').split('-').map(Number).filter(Boolean);
    const topic = /^CS (185|285|385|485W?)$/.test(code);
    const consent = /consent required/i.test(a?.consent ?? '') || /department consent/i.test(c?.consent ?? '');
    let rule = null, check = null;
    if (!a && !c) check = 'An official rule names this course, but it has no listing in the six Atlas terms checked.';
    else if (topic) check = 'Prerequisites depend on the topic offered that term.';
    else if (consent) check = 'Department consent is required.';
    else if (!a) check = 'It has no listing in the six Atlas terms checked, so its rule could not be read.';
    else if (kind === 'other') check = 'This course is outside CS and Math, so its own prerequisites are not tracked here.';
    // Atlas's text for MATH 111 is an exclusion ("students completing MATH 119 cannot enroll"), not a prerequisite.
    else if (code === 'MATH 111' && /^Students completing MATH 119 or equivalent cannot enroll for MATH 111\./.test(a.rule)) rule = null;
    else {
      const parsed = parseRule(a.rule);
      if (!parsed.ok) check = parsed.reason;
      else {
        rule = parsed.rule;
        if (!rule && a.notesMentionPrereq) check = 'Prerequisites appear only in the class notes.';
        // The two official sources must agree on whether a rule exists at all.
        else if (c && Boolean(c.group) !== Boolean(rule)) check = 'Atlas and the catalog disagree on whether this course has a prerequisite.';
      }
    }
    courses[code] = {
      code, title: topic || (c && /^CS (130R|190)$/.test(code)) ? c.title : (a?.title ?? c?.title ?? 'Named in an official rule'),
      credits: hours.length ? [Math.min(...hours), Math.max(...hours)] : null,
      kind, listed: Boolean(a || c), rule: check ? null : rule, check, consent,
      terms: (a?.terms ?? []).map((t) => TERMS[t]),
      source: a
        ? { name: `Course Atlas, ${TERMS[a.term]}`, url: `https://atlas.emory.edu/?keyword=${encodeURIComponent(code)}&srcdb=${a.term}` }
        : c ? { name: 'Emory College Catalog', url: `https://college.catalog.emory.edu/courses/${catalogIds[code]}` } : null,
      catalog: c ? `https://college.catalog.emory.edu/courses/${catalogIds[code]}` : null,
      checked, number,
    };
  };
  codes.forEach(add);
  for (const code of [...codes]) for (const named of coursesIn(courses[code].rule)) if (!courses[named]) add(named);
  const rank = { cs: 0, math: 1, oxford: 2, other: 3 };
  const list = Object.values(courses)
    .sort((x, y) => rank[x.kind] - rank[y.kind] || x.code.localeCompare(y.code))
    .map(({ number: _n, ...rest }) => rest);
  return { checked, termsChecked: ORDER.map((t) => TERMS[t]), courses: list };
}

let raw;
if (args.has('--cached')) raw = JSON.parse(await readFile(RAW, 'utf8'));
else {
  raw = await download();
  await mkdir('private', { recursive: true });
  await writeFile(RAW, JSON.stringify(raw, null, 1));
}
const data = assemble(raw);
if (args.has('--check')) {
  const old = JSON.parse(await readFile(OUT, 'utf8'));
  const bare = (d) => new Map(d.courses.map(({ checked: _c, ...c }) => [c.code, JSON.stringify(c)]));
  const a = bare(old), b = bare(data);
  const changed = [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k));
  console.log(changed.length ? `Changed since ${old.checked}: ${changed.join(', ')}` : `All ${b.size} records match the live sources (${data.checked}).`);
  process.exitCode = changed.length ? 1 : 0;
} else {
  await writeFile(OUT, `${JSON.stringify(data, null, 1)}\n`);
  const n = (f) => data.courses.filter(f).length;
  console.log(`${data.courses.length} records: ${n((c) => c.listed && !c.check)} with a readable rule, ${n((c) => c.check)} marked "check with your advisor" (${n((c) => !c.listed)} of those only named in rules).`);
}
