import { robotsAllow } from './polite.mjs';
export const CATALOG = 'https://college.catalog.emory.edu';
const SEASONS = { FALL: ['Fall'], SPRING: ['Spring'], SUMMER: ['Summer'], FALLSPRING: ['Fall', 'Spring'], FSS: ['Fall', 'Spring', 'Summer'] };
export const strip = (s) => (s ?? '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

export function readCatalogPage(html, id) {
  const f = Object.fromEntries([...html.matchAll(/<h3 class="field-label">(.*?)<\/h3><div class="field-value">(.*?)<\/div>/gs)].map((m) => [strip(m[1]), strip(m[2])]));
  if (!f['Subject Code'] || !f['Course Number'] || !f['Course Title']) throw new Error(`Catalog page ${id} no longer has the expected fields.`);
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
