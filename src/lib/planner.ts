/**
 * The planning logic. Pure functions, no UI.
 * Two official rules shape everything here (Emory CS FAQ):
 *   - a prerequisite must be finished before the course starts, never taken alongside it
 *   - an S grade satisfies a prerequisite
 */
import { byCode, courseOf, courses, type Season } from './catalog';
import { coursesIn, type Rule } from './rule';

export type Done = ReadonlySet<string>;
export type State = 'done' | 'ready' | 'locked' | 'check';

export function satisfied(rule: Rule | null, done: Done): boolean {
  if (!rule) return true;
  if ('course' in rule) return done.has(rule.course);
  return 'all' in rule ? rule.all.every((r) => satisfied(r, done)) : rule.any.some((r) => satisfied(r, done));
}

/** What is still needed: the rule with every finished part removed. */
export function missing(rule: Rule | null, done: Done): Rule | null {
  if (!rule || satisfied(rule, done)) return null;
  if ('course' in rule) return rule;
  const parts = ('all' in rule ? rule.all : rule.any).map((r) => missing(r, done)).filter((r) => r !== null);
  if (parts.length === 1) return parts[0]!;
  return 'all' in rule ? { all: parts } : { any: parts };
}

/** The Atlanta course that an Oxford or Z version corresponds to, by number. */
export function counterpart(code: string): string {
  const base = code.replace('_OX', '').replace(/^(CS 171|MATH 112)Z$/, '$1');
  return byCode.has(base) ? base : code;
}

/** Completed courses plus their Atlanta counterparts. Used for degree slots, never to unlock a course. */
export function withCounterparts(done: Done): Set<string> {
  return new Set([...done, ...[...done].map(counterpart)]);
}

export function stateOf(code: string, done: Done): State {
  if (done.has(code)) return 'done';
  const course = courseOf(code);
  if (course.check) return 'check';
  if (satisfied(course.rule, done)) return 'ready';
  // The rule names CS 253 but the student has CS_OX 253: plausible, not confirmed.
  return satisfied(course.rule, withCounterparts(done)) ? 'check' : 'locked';
}

/** Courses that become ready when `code` is completed. */
export function unlockedBy(code: string, done: Done): string[] {
  const after = new Set(done).add(code);
  return courses.filter((c) => stateOf(c.code, after) === 'ready' && stateOf(c.code, done) !== 'ready').map((c) => c.code);
}

/** Courses whose readable rule names `code`. */
const namedBy = (code: string) => courses.filter((c) => coursesIn(c.rule).includes(code)).map((c) => c.code);

/** Every course `code` counts toward, with what its rule still asks for once `code` is finished. */
export function opens(code: string): { code: string; also: Rule | null }[] {
  return namedBy(code).map((c) => ({ code: c, also: missing(courseOf(c).rule, new Set([code])) }));
}

/** Follow links outward one step at a time. Each course appears once, at its nearest step. */
function layersFrom(code: string, links: (code: string) => string[]): string[][] {
  const seen = new Set([code]), layers: string[][] = [];
  for (let from = [code]; ;) {
    const next = [...new Set(from.flatMap(links))].filter((c) => !seen.has(c));
    if (!next.length) return layers;
    next.forEach((c) => seen.add(c));
    layers.push(next);
    from = next;
  }
}
export const stepsAfter = (code: string) => layersFrom(code, namedBy);
export const stepsBefore = (code: string) => layersFrom(code, (c) => coursesIn(courseOf(c).rule));

export interface Path {
  /** Courses grouped by step. Everything in a step can be taken in the same semester. */
  steps: string[][];
  courses: string[];
  /** Courses on the path whose own prerequisites are not known. */
  unverified: string[];
}

/**
 * Exact search over every minimal set of courses that leads to `target`.
 * Prefers, in order: no consent-only courses on the way, no unverified courses, fewest courses, fewest semesters.
 * Oxford courses are used only when the target is itself at Oxford.
 */
export function shortestPath(target: string, done: Done): Path {
  const memo = new Map<string, Set<string>[]>();
  const toOxford = courseOf(target).kind === 'oxford';
  const usable = (code: string) => {
    const c = courseOf(code);
    return c.listed && (c.kind !== 'oxford' || toOxford);
  };
  function prune(sets: Set<string>[]): Set<string>[] {
    const kept: Set<string>[] = [];
    for (const s of [...sets].sort((a, b) => a.size - b.size)) if (!kept.some((k) => [...k].every((c) => s.has(c)))) kept.push(s);
    return kept;
  }
  function forRule(rule: Rule | null): Set<string>[] {
    if (!rule || satisfied(rule, done)) return [new Set()];
    if ('course' in rule) return usable(rule.course) ? forCourse(rule.course) : [];
    if ('any' in rule) return prune(rule.any.flatMap(forRule));
    return rule.all.map(forRule).reduce((left, right) => prune(left.flatMap((l) => right.map((r) => new Set([...l, ...r])))), [new Set<string>()]);
  }
  function forCourse(code: string): Set<string>[] {
    if (done.has(code)) return [new Set()];
    const known = memo.get(code);
    if (known) return known;
    const sets = forRule(courseOf(code).rule).map((s) => new Set(s).add(code));
    memo.set(code, sets);
    return sets;
  }
  const best = forCourse(target)
    .map((set) => describe(set, done))
    .sort((a, b) =>
      consents(a) - consents(b) || a.unverified.length - b.unverified.length || a.courses.length - b.courses.length ||
      a.steps.length - b.steps.length || a.courses.join().localeCompare(b.courses.join()))[0];
  if (!best) throw new Error(`No path to ${target}`);
  return best;
}

const consents = (p: Path) => p.courses.filter((c) => courseOf(c).consent).length;

function describe(set: ReadonlySet<string>, done: Done): Path {
  const have = new Set(done);
  const left = new Set(set);
  const steps: string[][] = [];
  while (left.size) {
    const step = [...left].filter((c) => satisfied(courseOf(c).rule, have)).sort();
    if (!step.length) throw new Error('Prerequisite cycle');
    step.forEach((c) => { left.delete(c); have.add(c); });
    steps.push(step);
  }
  const flat = steps.flat();
  return { steps, courses: flat, unverified: flat.filter((c) => courseOf(c).check) };
}

/* ---------- Degrees ---------- */

export type Degree = 'BA' | 'BS';
export interface Slot { id: string; label: string; accepts: (code: string) => boolean }

const REQUIRED = ['MATH 111', 'MATH 112', 'MATH 221', 'CS 170', 'CS 171', 'CS 224', 'CS 253', 'CS 255', 'CS 326', 'CS 350'];
export const MATH_SUBSTITUTES = ['MATH 315', 'MATH 346', 'MATH 347', 'MATH 351', 'MATH 361', 'MATH 362'];
// CS 323 is excluded by name on the degree pages. The rest are independent work, not classroom courses.
const NOT_ELECTIVES = new Set(['CS 323', 'CS 375R', 'CS 495A', 'CS 495BW', 'CS 497R', 'CS 498R', 'CS 499R']);
const level = (code: string) => (code.startsWith('CS ') && !NOT_ELECTIVES.has(code) ? Number(code[3]) : 0);
const oneOf = (list: string[]) => (code: string) => list.includes(code);

const COMMON: Slot[] = [
  ...REQUIRED.map((code) => ({ id: code, label: code, accepts: oneOf([code]) })),
  { id: 'practicum', label: 'CS 370 or CS 371W', accepts: oneOf(['CS 370', 'CS 371W']) },
  { id: 'area', label: 'CS 325, 329, 334 or 377', accepts: oneOf(['CS 325', 'CS 329', 'CS 334', 'CS 377']) },
];
export const DEGREES: Record<Degree, { name: string; url: string; slots: Slot[] }> = {
  BA: {
    name: 'Computer Science BA',
    url: 'https://computerscience.emory.edu/undergraduate/degrees-and-requirements/cs-ba.html',
    slots: [
      ...COMMON,
      ...[1, 2].map((n) => ({ id: `upper${n}`, label: '300- or 400-level CS', accepts: (c: string) => level(c) === 3 || level(c) === 4 })),
    ],
  },
  BS: {
    name: 'Computer Science BS',
    url: 'https://computerscience.emory.edu/undergraduate/degrees-and-requirements/cs-bs.html',
    slots: [
      ...COMMON,
      ...[1, 2, 3].map((n) => ({ id: `four${n}`, label: '400-level CS', accepts: (c: string) => level(c) === 4 })),
      ...[1, 2].map((n) => ({ id: `three${n}`, label: '300-level CS', accepts: (c: string) => level(c) === 3 })),
      { id: 'three3', label: '300-level CS or listed Math', accepts: (c: string) => level(c) === 3 || MATH_SUBSTITUTES.includes(c) },
    ],
  },
};

/**
 * Fill degree slots, using each course once. Slots are listed from most specific to most general,
 * which makes first-fit optimal. tests/bruteforce.test.ts checks that against every possible assignment.
 */
export function auditDegree(degree: Degree, codes: Iterable<string>): { slot: Slot; course: string | null }[] {
  const audit = DEGREES[degree].slots.map((slot) => ({ slot, course: null as string | null }));
  for (const code of new Set([...codes].map(counterpart))) {
    const open = audit.find((a) => !a.course && a.slot.accepts(code));
    if (open) open.course = code;
  }
  return audit;
}

/* ---------- Semester plans ---------- */

export interface Semester { term: string; courses: string[] }
export type Plan = Semester[];

const SEASONS: Season[] = ['Spring', 'Summer', 'Fall'];
const place = (term: string) => { const [season, year] = term.split(' ') as [Season, string]; return Number(year) * 3 + SEASONS.indexOf(season); };
const termAt = (n: number) => `${SEASONS[n % 3]} ${Math.floor(n / 3)}`;
export const seasonOf = (term: string) => term.split(' ')[0] as Season;
export const byTerm = (a: string, b: string) => place(a) - place(b);

export function nextTerm(term: string, summers = false): string {
  const next = termAt(place(term) + 1);
  return !summers && seasonOf(next) === 'Summer' ? termAt(place(term) + 2) : next;
}

/** Seasons with an official record: listed in Atlas then, or "typically offered" then in the catalog. */
export function seasonsFor(code: string): Set<Season> {
  const c = courseOf(code);
  return new Set([...c.terms.map(seasonOf), ...(c.catalog?.offered ?? [])]);
}
/** No record at all proves nothing about fall or spring, but summer always needs one. */
export function seasonFits(code: string, term: string): boolean {
  const seasons = seasonsFor(code), season = seasonOf(term);
  return seasons.has(season) || (seasons.size === 0 && season !== 'Summer');
}

/** Choose the courses still needed for a degree, each with everything it depends on. */
export function chooseCourses(degree: Degree, done: Done): Set<string> {
  const owned = withCounterparts(done);
  const chosen = new Set<string>();
  const add = (path: Path) => path.courses.forEach((c) => chosen.add(c));
  for (let guard = 0; guard < 40; guard++) {
    const open = auditDegree(degree, [...done, ...chosen]).find((s) => !s.course);
    if (!open) return chosen;
    const have = new Set([...owned, ...chosen]);
    const options = courses
      .filter((c) => open.slot.accepts(c.code) && !c.check && c.terms.length > 0 && !have.has(c.code))
      .map((c) => ({ c, path: shortestPath(c.code, have) }))
      .sort((a, b) =>
        a.path.unverified.length - b.path.unverified.length || a.path.courses.length - b.path.courses.length ||
        Number(a.c.kind === 'math') - Number(b.c.kind === 'math') || b.c.terms.length - a.c.terms.length || a.c.code.localeCompare(b.c.code));
    if (!options[0]) throw new Error(`Nothing fits ${open.slot.label}`);
    add(options[0].path);
  }
  throw new Error('Could not complete the degree');
}

export function draftPlan(degree: Degree, done: Done, start: string, perTerm = 3, summers = false): Plan {
  const left = chooseCourses(degree, done);
  const have = withCounterparts(done);
  const height = new Map<string, number>();
  const heightOf = (code: string): number => {
    const known = height.get(code);
    if (known !== undefined) return known;
    const above = [...left].filter((c) => coursesIn(courseOf(c).rule).includes(code)).map(heightOf);
    const h = above.length ? 1 + Math.max(...above) : 0;
    height.set(code, h);
    return h;
  };
  left.forEach(heightOf);

  const plan: Plan = [];
  for (let term = start; left.size; term = nextTerm(term, summers)) {
    const picks = [...left]
      .filter((c) => satisfied(courseOf(c).rule, have) && seasonFits(c, term))
      .sort((a, b) => height.get(b)! - height.get(a)! ||
        Number(seasonsFor(b).size === 1) - Number(seasonsFor(a).size === 1) || a.slice(-4).localeCompare(b.slice(-4)))
      .slice(0, perTerm);
    picks.forEach((c) => left.delete(c));
    picks.forEach((c) => have.add(c));
    // A summer with nothing to take is simply a summer off.
    if (picks.length || seasonOf(term) !== 'Summer') plan.push({ term, courses: picks });
    if (plan.length > 40) throw new Error('Plan did not finish');
  }
  return plan;
}

/** Put a semester in its place in the calendar. */
export function addSemester(plan: Plan, term: string): Plan {
  return plan.some((s) => s.term === term) ? plan : [...plan, { term, courses: [] }].sort((a, b) => byTerm(a.term, b.term));
}

export interface Warning {
  term: string;
  course: string;
  kind: 'prerequisite' | 'check' | 'season' | 'repeat';
  missing?: Rule;
  /** Missing courses that sit in the same semester. Emory does not allow that. */
  sameTerm?: string[];
}

export function checkPlan(plan: Plan, done: Done): Warning[] {
  const have = new Set(done);
  const out: Warning[] = [];
  for (const { term, courses: codes } of plan) {
    for (const code of codes) {
      const course = courseOf(code);
      if (have.has(code)) { out.push({ term, course: code, kind: 'repeat' }); continue; }
      if (course.check) out.push({ term, course: code, kind: 'check' });
      const gap = missing(course.rule, have);
      if (gap) {
        const covered = satisfied(course.rule, withCounterparts(have));
        out.push({ term, course: code, kind: covered ? 'check' : 'prerequisite', missing: gap, sameTerm: coursesIn(gap).filter((c) => codes.includes(c)) });
      }
      if (!seasonFits(code, term)) out.push({ term, course: code, kind: 'season' });
    }
    codes.forEach((c) => have.add(c));
  }
  return out;
}

export function moveCourse(plan: Plan, code: string, to: number): Plan {
  return plan.map((s, i) => {
    const rest = s.courses.filter((c) => c !== code);
    return { ...s, courses: i === to ? [...rest, code] : rest };
  });
}

export { sayCode, sayRule } from './say.ts';
