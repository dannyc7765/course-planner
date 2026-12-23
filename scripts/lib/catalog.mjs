import { robotsAllow } from './polite.mjs';
export const CATALOG = 'https://college.catalog.emory.edu';
const SEASONS = { FALL: ['Fall'], SPRING: ['Spring'], SUMMER: ['Summer'], FALLSPRING: ['Fall', 'Spring'], FSS: ['Fall', 'Spring', 'Summer'] };
const NAMED = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
export const strip = (s) => (s ?? '').replace(/<[^>]+>/g, '').replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (all, hex, dec, name) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : NAMED[name] ?? all)).replace(/\s+/g, ' ').trim();

/** Course page IDs from sitemap.xml. Its links name another host, so only the ID is used, always on CATALOG. */
export function courseIds(sitemap) {
  const ids = [...new Set([...sitemap.matchAll(/<loc>[^<]*\/courses\/(\d+)\/?<\/loc>/g)].map((m) => m[1]))];
  if (!ids.length) throw new Error('The catalog sitemap lists no course pages.');
  return ids;
}

/** Every labelled field on a course page except the description, which is never kept. */
export function readFacts(html, id) {
  const f = Object.fromEntries([...html.matchAll(/<h3 class="field-label">([^<]*)<\/h3><div class="field-value">(.*?)<\/div>/gs)].map((m) => [strip(m[1]), strip(m[2])]));
  // The label must be plain text: the empty "Cross Listed Courses" block has other markup and must not swallow the next label.
  delete f['Course Description'];
  // The department link near the top of the page. It gives subject codes a readable name in the filter.
  const dept = /<a href="\/departments\/[^"]*"[^>]*>([^<]+)<\/a>/.exec(html);
  if (dept) f.Department = strip(dept[1]);
  if (!f['Subject Code'] || !f['Course Number'] || !f['Course Title']) throw new Error(`Catalog page ${id} no longer has the expected fields.`);
  return f;
}

export function readCatalogPage(html, id) {
  const f = readFacts(html, id);
  return {
    code: `${f['Subject Code']} ${f['Course Number']}`,
    entry: {
      url: `${CATALOG}/courses/${id}`, title: f['Course Title'], credits: Number(f['Credit Hours Max']) || null,
      /** Emory's internal number for the prerequisite rule. A new number means the rule was replaced. */
      ruleId: f['Prerequisites'] || null,
      consent: /^department consent/i.test(f['Add Consent'] ?? ''),
      offered: SEASONS[f['Course Typically Offered']] ?? [],
    },
  };
}
export async function fetchCatalog(client, ids, log = () => {}) {
  await robotsAllow(client, CATALOG);
  const out = {};
  for (const [code, id] of Object.entries(ids)) {
    const page = readCatalogPage(await client.text(`${CATALOG}/courses/${id}`), id);
    if (page.code !== code) throw new Error(`Catalog page ${id} is now ${page.code}, not ${code}.`);
    out[code] = page.entry;
    log(client.count, code);
  }
  return out;
}
