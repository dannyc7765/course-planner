/**
 * An independent checker. It shares no logic with src/lib/planner.ts:
 *  - every rule below was typed by hand from the Atlas sentence, as a plain boolean expression,
 *    so a mistake in the parser or the data file shows up as a disagreement
 *  - "what is missing" and "shortest path" are found by trying subsets, smallest first
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { byCode, courses } from '../src/lib/catalog';
import { auditDegree, checkPlan, draftPlan, missing, opens, shortestPath, stateOf, type Plan } from '../src/lib/planner';
import { coursesIn } from '../src/lib/rule';

type Has = (code: string) => boolean;
const C = (n: string) => `CS ${n}`, X = (n: string) => `CS_OX ${n}`, M = (n: string) => `MATH ${n}`, MX = (n: string) => `MATH_OX ${n}`;
const HAND: Record<string, (h: Has) => boolean> = {
  'CS 110': () => true, 'CS 130R': () => true, 'CS 170': () => true, 'CS 190': () => true, 'CS 323': () => true,
  'MATH 111': () => true, 'MATH 170': () => true, 'CS_OX 170': () => true, 'MATH_OX 111': () => true, 'QTM_OX 100': () => true,
  'CS 171': (h) => h(C('170')) || h(X('170')),
  'CS 211': (h) => (h(M('111')) || h(MX('111')) || h('QTM 100') || h('QTM_OX 100')) && (h(C('110')) || h(C('170')) || h(X('170'))),
  'CS 224': (h) => (h(C('170')) || h(X('170'))) && (h(M('111')) || h(MX('111'))),
  'CS 253': (h) => h(C('171')) || h(C('171Z')) || h(X('171')),
  'CS 255': (h) => h(C('171')) || h(C('171Z')) || h(X('171')),
  'CS 312': (h) => h(C('211')) || h(C('323')) || h(C('325')) || h(C('334')) || h(C('470')),
  'CS 315': (h) => h(C('253')) || h(X('253')),
  'CS 325': (h) => (h(C('224')) || h(X('224'))) && h(C('253')),
  'CS 326': (h) => (h(C('170')) || h(X('170'))) && (h(C('171')) || h(X('171'))) && (h(C('224')) || h(X('224'))) && h(C('253')),
  'CS 329': (h) => h(C('171')) || h(C('171Z')) || h(X('171')),
  'CS 334': (h) => (h(C('224')) || h(X('224'))) && (h(C('253')) || h(X('253'))) && (h(M('221')) || h(MX('221')) || h(M('275')) || h(M('321'))),
  'CS 350': (h) => h(C('253')) && h(C('255')),
  'CS 355': (h) => h(C('253')) && h(C('255')),
  'CS 370': (h) => h(C('253')),
  'CS 371W': (h) => h(C('325')) || h(C('334')),
  'CS 377': (h) => h(C('253')),
  'CS 424': (h) => h(C('326')),
  'CS 441': (h) => h(C('253')) || h(X('253')),
  'CS 442': (h) => h(C('334')),
  'CS 443': (h) => h(C('325')),
  'CS 444': (h) => h(C('334')),
  'CS 452': (h) => h(C('350')),
  'CS 455': (h) => h(C('350')),
  'CS 456': (h) => h(C('326')),
  'CS 460': (h) => h(C('334')),
  'CS 463': (h) => h('PHYS 220') || h(M('221')) || h(MX('221')),
  'CS 470': (h) => h(C('224')) && h(C('253')),
  'CS 480': (h) => h('ECON 320') && h(C('334')),
  'MATH 112': (h) => h(M('111')) || h(MX('111')) || h(M('115')) || h(M('119')) || h(MX('119')),
  'MATH 210': (h) => h(M('111')) || h(M('111L')) || h(MX('111')),
  'MATH 211': (h) => h(M('112')) || h(M('112Z')) || h(MX('112')) || h(MX('112Z')),
  'MATH 212': (h) => h(M('112')) || h(M('112S')) || h(M('112Z')),
  'MATH 221': (h) => h(M('111')) || h(MX('111')) || h(M('112')) || h(MX('112')) || h(M('112Z')),
  'MATH 276': (h) => h(M('275')),
  'MATH 315': (h) => (h(M('221')) || h(MX('221')) || h(M('275')) || h(M('321'))) && (h(C('170')) || h(X('170')) || h(M('170'))),
  'MATH 321': (h) => h(M('250')) || h(MX('250')) || h(MX('250Q')) || h(M('276')),
  'MATH 346': (h) => (h(M('221')) || h(MX('221')) || h(M('275')) || h(M('321'))) && (h(C('170')) || h(X('170')) || h(M('170'))),
  'MATH 347': (h) => (h(M('211')) || h('PHYS 211') || h(MX('211')) || h(M('276'))) && (h(M('221')) || h(MX('221')) || h(M('321'))) && (h(M('250')) || h(MX('250')) || h(M('276'))),
  'MATH 351': (h) => (h(M('211')) || h(MX('211')) || h(M('276'))) && (h(M('212')) || h(MX('212'))) && (h(M('221')) || h(MX('221')) || h(M('275')) || h(M('321'))),
  'MATH 361': (h) => h(M('210')) || h(MX('210')) || h(M('211')) || h('PHYS 211') || h(MX('211')) || h(M('276')),
  'MATH 362': (h) => h(M('361')),
  'CS_OX 171': (h) => h(C('170')) || h(X('170')),
  'CS_OX 253': (h) => h(C('171')) || h(C('171Z')) || h(X('171')),
  'MATH_OX 112': (h) => h(M('111')) || h(MX('111')),
  'MATH_OX 210': (h) => h(MX('111')),
  'MATH_OX 211': (h) => h(MX('112')) || h(MX('112Z')) || h(M('112')),
  'MATH_OX 212': (h) => h(MX('112')) || h(MX('112Z')) || h(M('112')),
  'MATH_OX 221': (h) => h(M('111')) || h(MX('111')) || h(M('112')) || h(MX('112')) || h(M('112Z')),
  'MATH_OX 250': (h) => h(MX('112')) || h(MX('112Z')) || h(M('112')),
};
// Which Atlanta course each Oxford or Z version corresponds to, also typed by hand.
const TWIN: Record<string, string> = {
  'CS_OX 170': 'CS 170', 'CS_OX 171': 'CS 171', 'CS 171Z': 'CS 171', 'CS_OX 224': 'CS 224', 'CS_OX 253': 'CS 253',
  'MATH_OX 111': 'MATH 111', 'MATH_OX 112': 'MATH 112', 'MATH_OX 112Z': 'MATH 112', 'MATH 112Z': 'MATH 112', 'MATH_OX 119': 'MATH 119',
  'MATH_OX 210': 'MATH 210', 'MATH_OX 211': 'MATH 211', 'MATH_OX 212': 'MATH 212', 'MATH_OX 221': 'MATH 221', 'MATH_OX 250': 'MATH 250', 'QTM_OX 100': 'QTM 100',
};

const HISTORIES = Number(process.env.HISTORIES ?? 12_000);
const SEED = Number(process.env.SEED ?? 20261223);
function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const random = rng(SEED);
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(random() * xs.length)]!;
const codes = courses.map((c) => c.code);

/** Half are arbitrary sets of courses, half are histories a student could really have. */
function history(i: number): string[] {
  const size = Math.floor(random() * 16);
  const out = new Set<string>();
  for (let tries = 0; out.size < size && tries < 80; tries++) {
    const code = pick(codes);
    if (i % 2 === 0 || !HAND[code] || HAND[code]((c) => out.has(c))) out.add(code);
  }
  return [...out];
}
function* subsets(items: string[], size: number, from = 0, chosen: string[] = []): Generator<string[]> {
  if (chosen.length === size) { yield chosen; return; }
  for (let i = from; i <= items.length - (size - chosen.length); i++) yield* subsets(items, size, i + 1, [...chosen, items[i]!]);
}
const flat = (code: string) => [...new Set(coursesIn(byCode.get(code)!.rule))];

describe(`brute-force comparison (${HISTORIES} histories, seed ${SEED})`, () => {
  it('covers exactly the courses whose rule is readable', () => {
    expect(Object.keys(HAND).sort()).toEqual(courses.filter((c) => !c.check).map((c) => c.code).sort());
  });

  it('agrees on what every course opens, and what else is needed', () => {
    const truth = (r: ReturnType<typeof missing>, h: Has): boolean => !r || ('course' in r ? h(r.course) : 'all' in r ? r.all.every((x) => truth(x, h)) : r.any.some((x) => truth(x, h)));
    for (const code of codes) {
      const claimed = new Map(opens(code).map((o) => [o.code, o.also]));
      for (const [target, test] of Object.entries(HAND)) {
        // `code` matters to `target` exactly when, for some set of other courses, adding it changes the answer.
        const others = flat(target).filter((c) => c !== code);
        let matters = false;
        for (let mask = 0; mask < 1 << others.length; mask++) {
          const extra = new Set(others.filter((_, b) => mask & (1 << b)));
          const after = test((c) => c === code || extra.has(c));
          if (after !== test((c) => extra.has(c))) matters = true;
          if (claimed.has(target) && truth(claimed.get(target)!, (c) => extra.has(c)) !== after) throw new Error(`${code} opens ${target}: "also needs" is wrong with [${[...extra]}]`);
        }
        if (matters !== claimed.has(target)) throw new Error(`${code} opens ${target}: planner says ${claimed.has(target)}, checker says ${matters}`);
        claimed.delete(target);
      }
      expect([...claimed.keys()], `${code} claims to open a course with no readable rule`).toEqual([]);
    }
  });

  it('agrees on every course, every missing requirement, a shortest path and a plan', () => {
    let drafts = 0, emptyTerms = 0, degrees = 0, states = 0, gaps = 0, paths = 0, plans = 0;
    const targets = Object.keys(HAND).filter((c) => /^(CS|MATH) /.test(c));
    for (let i = 0; i < HISTORIES; i++) {
      const list = history(i);
      const done = new Set(list);
      const credit = new Set(done);
      for (const c of list) if (TWIN[c]) credit.add(TWIN[c]);
      const strict: Has = (c) => done.has(c), loose: Has = (c) => credit.has(c);

      for (const code of codes) {
        const test = HAND[code];
        const want = done.has(code) ? 'done' : !test ? 'check' : test(strict) ? 'ready' : test(loose) ? 'check' : 'locked';
        const got = stateOf(code, done);
        if (got !== want) throw new Error(`${code} with [${list}]: planner says ${got}, checker says ${want}`);
        states++;
      }

      // Missing: a set of extra courses satisfies the reported gap exactly when it really unlocks the course.
      const code = pick(targets);
      const gap = missing(byCode.get(code)!.rule, done);
      const named = flat(code).filter((c) => !done.has(c));
      if (gap) expect(coursesIn(gap).every((c) => !done.has(c)), `${code} reports a finished course as missing`).toBe(true);
      const truth = (r: typeof gap, h: Has): boolean => !r || ('course' in r ? h(r.course) : 'all' in r ? r.all.every((x) => truth(x, h)) : r.any.some((x) => truth(x, h)));
      for (let mask = 0; mask < 1 << named.length; mask++) {
        const extra = new Set(named.filter((_, b) => mask & (1 << b)));
        if (truth(gap, (c) => extra.has(c)) !== HAND[code]!((c) => done.has(c) || extra.has(c))) throw new Error(`Missing list for ${code} with [${list}] is wrong for +[${[...extra]}]`);
        gaps++;
      }

      paths += checkPath(pick(targets), done);
      plans += checkRandomPlan(done);
      degrees += checkDegree(i % 2 ? 'BA' : 'BS', done);
      if (i % 10 === 1) { emptyTerms += checkDraft(i % 20 === 1 ? 'BA' : 'BS', done); drafts++; }
    }
    mkdirSync('reports', { recursive: true });
    writeFileSync('reports/bruteforce.json', `${JSON.stringify({ histories: HISTORIES, seed: SEED, courseStates: states, missingChecks: gaps, shortestPaths: paths, plans, degreeAudits: degrees, drafts, emptyTerms, disagreements: 0 }, null, 1)}\n`);
    expect(paths).toBe(HISTORIES);
  }, 240_000);
});

/** Can all of `set` be finished, starting from `done`, one prerequisite-respecting course at a time? */
function feasible(set: string[], done: ReadonlySet<string>): boolean {
  const have = new Set(done);
  let left = set;
  while (left.length) {
    const rest = left.filter((c) => { if (HAND[c] && !HAND[c]((x) => have.has(x))) return true; have.add(c); return false; });
    if (rest.length === left.length) return false;
    left = rest;
  }
  return true;
}
const cost = (set: string[]) => {
  const n = (f: (c: string) => boolean) => set.filter(f).length;
  return [n((c) => byCode.get(c)!.consent), n((c) => !HAND[c]), set.length] as const;
};
function checkPath(target: string, done: Set<string>): number {
  const path = shortestPath(target, done);
  if (done.has(target)) { expect(path.courses).toEqual([]); return 1; }
  expect(path.courses.at(-1)).toBe(target);
  if (!feasible(path.courses, done)) throw new Error(`Path to ${target} from [${[...done]}] breaks a prerequisite: ${path.courses}`);
  // Everything that could possibly appear on a path, then every subset of it, smallest first.
  const pool = new Set<string>();
  const grow = (code: string) => flat(code).forEach((c) => {
    const k = byCode.get(c)!;
    if (!k.listed || k.kind === 'oxford' || done.has(c) || pool.has(c)) return;
    pool.add(c); grow(c);
  });
  grow(target);
  const mine = cost(path.courses);
  const better = (a: readonly number[], b: readonly number[]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! < b[i]!; return false; };
  // Consent and unverified counts outrank length, so also look at sets longer than the answer when it uses any.
  const limit = mine[0] || mine[1] ? pool.size : mine[2] - 1;
  for (let size = 0; size <= limit; size++) for (const extra of subsets([...pool], size)) {
    const set = [...extra, target];
    if (better(cost(set), mine) && feasible(set, done)) throw new Error(`Path to ${target} from [${[...done]}] is not shortest: ${path.courses} vs ${set}`);
  }
  return 1;
}

function checkRandomPlan(done: Set<string>): number {
  const plan: Plan = ['Fall 2027', 'Spring 2028', 'Fall 2028'].map((term) => ({ term, courses: [] }));
  const used = new Set(done);
  for (let i = 0; i < 6; i++) { const c = pick(codes); if (!used.has(c)) { used.add(c); pick(plan).courses.push(c); } }
  const flagged = new Set(checkPlan(plan, done).filter((w) => w.missing).map((w) => w.course));
  const have = new Set(done);
  for (const s of plan) {
    for (const c of s.courses) {
      const broken = Boolean(HAND[c]) && !HAND[c]!((x) => have.has(x));
      if (flagged.has(c) !== broken) throw new Error(`Plan check for ${c} is wrong: ${JSON.stringify(plan)} after [${[...done]}]`);
    }
    s.courses.forEach((c) => have.add(c));
  }
  return 1;
}

/** Degree slots typed by hand from the department pages, filled by trying every assignment. */
const FIXED = ['MATH 111', 'MATH 112', 'MATH 221', 'CS 170', 'CS 171', 'CS 224', 'CS 253', 'CS 255', 'CS 326', 'CS 350'];
const any300 = ['CS 312', 'CS 315', 'CS 325', 'CS 326', 'CS 329', 'CS 334', 'CS 350', 'CS 355', 'CS 370', 'CS 371', 'CS 371W', 'CS 377', 'CS 385'];
const any400 = ['CS 424', 'CS 428', 'CS 429', 'CS 441', 'CS 442', 'CS 443', 'CS 444', 'CS 452', 'CS 453', 'CS 455', 'CS 456', 'CS 460', 'CS 463', 'CS 470', 'CS 480', 'CS 485', 'CS 485W'];
const both = [['CS 370', 'CS 371W'], ['CS 325', 'CS 329', 'CS 334', 'CS 377']];
const SLOTS = {
  BA: [...both, [...any300, ...any400], [...any300, ...any400]],
  BS: [...both, any300, any300, [...any300, 'MATH 315', 'MATH 346', 'MATH 347', 'MATH 351', 'MATH 361', 'MATH 362'], any400, any400, any400],
};
function checkDegree(degree: 'BA' | 'BS', done: Set<string>): number {
  const owned = new Set([...done].map((c) => TWIN[c] ?? c));
  // Add upper-level courses so the elective slots are really contested.
  for (let i = 0; i < 5; i++) owned.add(pick([...any300, ...any400, 'MATH 315', 'MATH 346', 'MATH 361']));
  const electives = [...owned].filter((c) => !FIXED.includes(c));
  const best = (slot: number, used: Set<string>): number => {
    if (slot === SLOTS[degree].length) return 0;
    let top = best(slot + 1, used);
    for (const c of electives) if (!used.has(c) && SLOTS[degree][slot]!.includes(c)) top = Math.max(top, 1 + best(slot + 1, new Set(used).add(c)));
    return top;
  };
  const want = FIXED.filter((c) => owned.has(c)).length + best(0, new Set());
  const got = auditDegree(degree, owned).filter((s) => s.course).length;
  if (got !== want) throw new Error(`${degree} audit fills ${got} slots, best is ${want}: ${[...owned]}`);
  return 1;
}

/** A drafted plan must finish the degree, repeat nothing, respect the limit and never break a rule. */
function checkDraft(degree: 'BA' | 'BS', done: Set<string>): number {
  const plan = draftPlan(degree, done, pick(['Fall 2027', 'Spring 2028', 'Summer 2027']), 3, random() < 0.5);
  const credit = new Set([...done].flatMap((c) => [c, TWIN[c] ?? c]));
  const all = plan.flatMap((s) => s.courses);
  const say = `${degree} draft after [${[...done]}]: ${JSON.stringify(plan)}`;
  if (new Set(all).size !== all.length || all.some((c) => credit.has(c))) throw new Error(`Repeated course. ${say}`);
  if (auditDegree(degree, [...done, ...all]).some((s) => !s.course)) throw new Error(`Unfilled requirement. ${say}`);
  for (const s of plan) {
    if (s.courses.length > 3) throw new Error(`Too many courses. ${say}`);
    for (const c of s.courses) if (HAND[c] && !HAND[c]((x) => credit.has(x))) throw new Error(`${c} is too early. ${say}`);
    s.courses.forEach((c) => credit.add(c));
  }
  return plan.filter((s) => !s.courses.length).length;
}
