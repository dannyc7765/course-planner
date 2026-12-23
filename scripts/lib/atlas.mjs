// Course Atlas reader. OFF by default: on 2026-12-23 Atlas began answering automated requests with a browser check.
// It runs only when ATLAS_ACCESS=permitted, which should be set only once Emory has said yes.
import { strip } from './catalog.mjs';
export const ATLAS = 'https://atlas.emory.edu';

/** Terms are read from Atlas's own menu, so a new Spring, Summer or Fall appears without a code change. */
export function readTerms(html) {
  const terms = [...html.matchAll(/"code":"(\d{4})","name":"((?:Spring|Summer|Fall) 20\d\d)"[^}]*?"status":"([^"]*)"/g)]
    .map(([, code, name, status]) => ({ code, name, open: status !== 'historical' }));
  const unique = [...new Map(terms.map((t) => [t.code, t])).values()].sort((a, b) => b.code - a.code);
  if (!unique.length) throw new Error('No terms found in the Atlas menu.');
  return unique;
}
/** Search open terms, plus any term not stored yet that is as recent as the oldest stored one. */
export function termsToSearch(live, stored) {
  const known = new Set(stored.map((t) => t.code)), oldest = Math.min(...stored.map((t) => Number(t.code)));
  return live.filter((t) => t.open || (!known.has(t.code) && Number(t.code) >= oldest));
}
export async function fetchAtlas(client, subjects, stored, log = () => {}) {
  const call = async (route, body) => {
    const text = await client.text(`${ATLAS}/api/?page=fose&route=${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = JSON.parse(text);
    if (data.fatal || data.error) throw new Error(`Atlas reported an error: ${data.fatal ?? data.error}`);
    return data;
  };
  const live = readTerms(await client.text(`${ATLAS}/`));
  const search = termsToSearch(live, stored);
  const latest = {}, seen = {};
  for (const term of search) for (const [subject, pattern] of Object.entries(subjects)) {
    const { results } = await call('search', { other: { srcdb: term.code }, criteria: [{ field: 'subject', value: subject }] });
    if (!Array.isArray(results)) throw new Error('Atlas search changed its format.');
    for (const r of results) {
      const [s, n] = r.code.split(' ');
      if (r.isCancelled || s !== subject || parseInt(n) >= 500 || !new RegExp(`^(${pattern})$`).test(n)) continue;
      (seen[r.code] ??= new Set()).add(term.name);
      latest[r.code] ??= { ...r, term };
    }
    log(client.count, `${term.name} ${subject}`);
  }
  const records = {};
  for (const [code, r] of Object.entries(latest)) {
    const d = await call('details', { group: `code:${code}`, key: `crn:${r.crn}`, srcdb: r.term.code, matched: `crn:${r.crn}` });
    if (d.code !== code) throw new Error(`Atlas returned ${d.code} for ${code}`);
    records[code] = {
      title: strip(d.title), hours: strip(d.hours_html), rule: strip(d.registration_restrictions), consent: /consent required/i.test(d.consent_required ?? ''),
      notesMentionPrereq: /prereq/i.test(d.clssnotes ?? ''), term: r.term.code, terms: [...seen[code]],
    };
    log(client.count, code);
  }
  const terms = [...new Map([...stored, ...live.filter((t) => search.includes(t) || stored.some((s) => s.code === t.code))].map((t) => [t.code, t])).values()].sort((a, b) => b.code - a.code);
  return { terms, searched: search.map((t) => t.name), records };
}
