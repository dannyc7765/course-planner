import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { courses, courseOf } from '../src/lib/catalog';
import { knowsRule, NO_FILTERS, readIndex, sayCoverage, search, type CatalogCourse, type Filters, type Index } from '../src/lib/explore';
import { stateOf } from '../src/lib/planner';
import { reportLink } from '../src/lib/report';
// @ts-expect-error plain JavaScript
import { buildIndex } from '../scripts/lib/courses.mjs';
// @ts-expect-error plain JavaScript
import { gerGroups } from '../scripts/lib/ger.mjs';

const DIR = 'src/data/subjects';
const subjects: Record<string, { code: string; name: string; courses: CatalogCourse[] }> = Object.fromEntries(readdirSync(DIR).map((f) => JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8'))).map((s) => [s.code, s]));
const index = JSON.parse(readFileSync('src/data/index.json', 'utf8')) as Index;
const data = readIndex(index);
const every = Object.values(subjects).flatMap((s) => s.courses.map((c) => ({ code: `${s.code} ${c.number}`, subject: s.code, ...c })));
const find = (part: Partial<Filters>) => search(data.entries, { ...NO_FILTERS, ...part });

describe('all-subject data', () => {
  it('stores only the agreed facts, and no description', () => {
    for (const c of every) {
      expect(Object.keys(c).sort()).toEqual(['code', 'consent', 'credits', 'ger', 'id', 'number', 'offered', 'prerequisite', 'subject', 'title']);
      expect(c.id).toMatch(/^\d+$/);
      expect(c.title.length, c.code).toBeLessThan(150);
      expect(typeof c.prerequisite).toBe('boolean');
    }
    expect(new Set(every.map((c) => c.id)).size).toBe(every.length);
  });
  it('has an index that matches the subject files exactly', () => {
    expect(index).toEqual(JSON.parse(JSON.stringify(buildIndex(subjects))));
    expect(data.total).toBe(every.length);
  });
});

describe('coverage', () => {
  it('states the gap when courses are missing, and claims "all" only when none are', () => {
    expect(sayCoverage(3400, 3489, 'May 1')).toBe('Covers 3,400 of the 3,489 entries the Emory College catalog listed on May 1. 89 are missing. Courses added since then may be missing.');
    expect(sayCoverage(3488, 3489, 'May 1')).toContain('1 is missing.');
    expect(sayCoverage(3489, 3489, 'May 1')).toBe('Covers all 3,489 entries the Emory College catalog listed on May 1. Courses added since then may be missing.');
  });
});

describe('GER labels', () => {
  it('split into the requirements they name, and unknown ones claim nothing', () => {
    expect(gerGroups('Humanities&Arts w. CW/ETHN(*)')).toEqual(['Humanities and Arts', 'Continuing Communication and Writing', 'Race and Ethnicity']);
    expect(gerGroups('Social Sciences with ETHN(*)')).toEqual(['Social Sciences', 'Race and Ethnicity']);
    expect(gerGroups('Natural Sciences(*)')).toEqual(['Natural Sciences']);
    expect(gerGroups('Health(*)')).toEqual(['Health']);
    expect(gerGroups('History, Society, Cultures')).toEqual(['History, Society, Cultures']);
    expect(gerGroups('Natural Sciences w. NEW(*)')).toEqual([]);
    expect(gerGroups('Something else')).toEqual([]);
    expect(gerGroups(null)).toEqual([]);
  });
});

describe('search', () => {
  it('puts a course first when its exact number is typed, spaced or not', () => {
    const step = Math.max(1, Math.floor(every.length / 400));
    for (let i = 0; i < every.length; i += step) {
      const { code } = every[i]!;
      expect(find({ query: code })[0]?.code, code).toBe(code);
      // A placeholder such as GENEDRQT IECS has no number to mark where the subject ends, so it needs its space.
      if (/ \d/.test(code)) expect(find({ query: code.toLowerCase().replace(' ', '') })[0]?.code, code).toBe(code);
    }
  });
  it('finds a course by its title, in any word order', () => {
    for (let i = 0; i < every.length; i += Math.max(1, Math.floor(every.length / 200))) {
      const c = every[i]!, words = c.title.split(/\s+/);
      expect(find({ query: c.title }).map((e) => e.code), c.title).toContain(c.code);
      expect(find({ query: words.reverse().join(' ') }).map((e) => e.code), c.title).toContain(c.code);
    }
  });
  it('returns nothing for nonsense, and still finds part of a word when nothing starts with it', () => {
    expect(find({ query: 'zzqx' })).toEqual([]);
    expect(find({ query: '!!!' })).toEqual([]);
    expect(find({ query: 'gorithms' }).map((e) => e.code)).toContain('CS 326');
  });
  it('still finds Oxford courses that only the CS and Math rules name', () => {
    expect(find({ query: 'oxford cs 253' })[0]?.code).toBe('CS_OX 253');
  });
});

describe('filters', () => {
  // The same questions answered straight from the subject files, without the index.
  const naive = (f: Partial<Filters>) => every.filter((c) => (!f.subject || c.subject === f.subject) && (!f.ger || gerGroups(c.ger).includes(f.ger)) && (!f.usual || c.offered.includes(f.usual as never))
    && (!f.credits || (c.credits !== null && Number(f.credits) >= c.credits[0] && Number(f.credits) <= c.credits[1]))).map((c) => c.code).sort();
  const got = (f: Partial<Filters>) => find(f).filter((e) => subjects[e.subject]?.courses.some((c) => `${e.subject} ${c.number}` === e.code)).map((e) => e.code).sort();
  const options = { subject: Object.keys(subjects), ger: index.ger, credits: ['1', '2', '3', '4', '5'], usual: ['Fall', 'Spring', 'Summer', 'Irregular'] };
  it('match the subject files for every single option', () => {
    for (const [key, values] of Object.entries(options)) for (const v of values) expect(got({ [key]: v }), `${key} ${v}`).toEqual(naive({ [key]: v }));
  });
  it('match for 500 random combinations', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 500; i++) {
      const f = Object.fromEntries(Object.entries(options).filter(() => random() < 0.5).map(([k, v]) => [k, v[Math.floor(random() * v.length)]!]));
      expect(got(f), JSON.stringify(f)).toEqual(naive(f));
    }
  });
});

describe('courses whose rule was not read', () => {
  it('are never known, never ready and never given a rule', () => {
    const tracked = new Set(courses.map((c) => c.code));
    for (const c of every) if (!tracked.has(c.code)) { expect(knowsRule(c.code), c.code).toBe(false); expect(() => courseOf(c.code)).toThrow(); }
    for (const c of courses) if (!knowsRule(c.code)) { expect(c.rule === null || c.code.startsWith('QTM')).toBe(true); if (!c.rule && c.check) expect(stateOf(c.code, new Set())).toBe('check'); }
  });
  it('get a report link that says so', () => {
    const body = new URL(reportLink('CHEM 150', { shown: 'Has a prerequisite. See Atlas.', source: 'Emory College Catalog, https://college.catalog.emory.edu/courses/1', read: '2026-12-23' })).searchParams.get('body')!;
    expect(body).toContain('CHEM 150'); expect(body).toContain('Has a prerequisite. See Atlas.'); expect(body).toContain('college.catalog.emory.edu/courses/1');
  });
});
