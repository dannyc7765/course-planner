/** Search and filters across every subject. Pure functions, plus two loaders for the split data files. */
import { byCode, courses } from './catalog';
import { sayCode } from './say';

export type Usual = 'Fall' | 'Spring' | 'Summer' | 'Irregular';
export interface Entry { code: string; subject: string; title: string; credits: [number, number] | null; ger: string[]; offered: Usual[]; words: string[] }
export interface Filters { query: string; subject: string; ger: string; credits: string; usual: string }
export const NO_FILTERS: Filters = { query: '', subject: '', ger: '', credits: '', usual: '' };
export interface Index { ger: string[]; seasons: string[]; subjects: { code: string; name: string; numbers: string[]; titles: string[]; credits: (number | number[])[]; ger: number[]; offered: number[] }[] }
export interface CatalogCourse { id: string; number: string; title: string; credits: [number, number] | null; ger: string | null; offered: Usual[]; consent: boolean; prerequisite: boolean }
export interface Catalogue { entries: Entry[]; find: ReadonlyMap<string, Entry>; subjects: { code: string; name: string }[]; ger: string[]; total: number }

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/([a-z])(\d)/g, '$1 $2').split(/[^a-z0-9]+/).filter(Boolean);

export function readIndex(index: Index): Catalogue {
  const pick = <T,>(all: T[], bits: number) => all.filter((_, i) => bits & (1 << i));
  const entries: Entry[] = index.subjects.flatMap((s) => s.numbers.map((n, i) => {
    const k = s.credits[i]!, code = `${s.code} ${n}`;
    return { code, subject: s.code, title: s.titles[i]!, credits: Array.isArray(k) ? k as [number, number] : k ? [k, k] as [number, number] : null, ger: pick(index.ger, s.ger[i]!), offered: pick(index.seasons, s.offered[i]!) as Usual[], words: plain(`${code} ${s.titles[i]}`) };
  }));
  const total = entries.length, have = new Set(entries.map((e) => e.code));
  // Oxford and rule-only courses are not in the College catalog, but the CS and Math rules name them.
  for (const c of courses) if (!have.has(c.code)) entries.push({ code: c.code, subject: c.code.split(' ')[0]!, title: c.title, credits: c.credits, ger: [], offered: [], words: plain(`${sayCode(c.code)} ${c.title}`) });
  return { entries, find: new Map([...entries].reverse().map((e) => [e.code, e])), subjects: index.subjects.map(({ code, name }) => ({ code, name })), ger: index.ger, total };
}

/** Every word must match. A word matches the start of a word in the number or title; only if nothing does, anywhere inside one. */
export function search(all: Entry[], f: Filters): Entry[] {
  const pool = all.filter((e) => (!f.subject || e.subject === f.subject) && (!f.ger || e.ger.includes(f.ger)) && (!f.usual || e.offered.includes(f.usual as Usual))
    && (!f.credits || (e.credits !== null && e.credits[0] <= Number(f.credits) && Number(f.credits) <= e.credits[1])));
  const words = plain(f.query);
  if (!words.length) return f.query.trim() ? [] : pool;
  let hits = pool.filter((e) => words.every((w) => e.words.some((x) => x.startsWith(w))));
  if (!hits.length) hits = pool.filter((e) => words.every((w) => e.words.some((x) => x.includes(w))));
  const text = words.join(' ');
  const rank = (e: Entry) => {
    const code = plain(e.code).join(' '), title = e.words.slice(code.split(' ').length).join(' ');
    if (code === text) return 0;
    if (code.startsWith(text)) return 1;
    if (title.startsWith(text)) return 2;
    return words.every((w) => e.words.includes(w)) ? 3 : 4;
  };
  return hits.map((e) => ({ e, r: rank(e) })).sort((a, b) => a.r - b.r).map((x) => x.e);
}
/** An honest sentence about how much of the catalog is here. The gap is worked out, never typed in. */
export function sayCoverage(have: number, total: number, day: string): string {
  const n = (x: number) => x.toLocaleString('en-US'), gap = total - have;
  const start = gap > 0 ? `Covers ${n(have)} of the ${n(total)} entries the Emory College catalog listed on ${day}. ${n(gap)} ${gap === 1 ? 'is' : 'are'} missing.` : `Covers all ${n(total)} entries the Emory College catalog listed on ${day}.`;
  return `${start} Courses added since then may be missing.`;
}
export const anyFilter = (f: Filters) => Boolean(f.query.trim() || f.subject || f.ger || f.credits || f.usual);

let index: Promise<Catalogue> | null = null;
export const loadIndex = () => (index ??= import('../data/index.json').then((m) => readIndex(m.default as unknown as Index), (e) => { index = null; throw e; }));

const files = import.meta.glob<{ courses: CatalogCourse[] }>('../data/subjects/*.json', { import: 'default' });
/** Catalog facts for one course. Null when the College catalog does not list it. */
export async function loadCourse(code: string): Promise<CatalogCourse[]> {
  const [subject, number] = code.split(' ') as [string, string], file = files[`../data/subjects/${subject}.json`];
  return file ? (await file()).courses.filter((c) => c.number === number) : [];
}

/**
 * What the site may say about prerequisites. Only courses whose official rule was read get a rule.
 * Everything else is sent to Atlas, and is never described as ready to take.
 */
export function knowsRule(code: string): boolean {
  const c = byCode.get(code);
  return Boolean(c && c.kind !== 'other');
}
