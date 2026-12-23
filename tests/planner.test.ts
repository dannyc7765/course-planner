import { describe, expect, it } from 'vitest';
import { byCode, courseOf, courses } from '../src/lib/catalog';
import { addSemester, auditDegree, checkPlan, chooseCourses, DEGREES, draftPlan, missing, moveCourse, nextTerm, opens, sayRule, seasonFits, seasonsFor, shortestPath, stateOf, stepsAfter, stepsBefore, unlockedBy, type Degree } from '../src/lib/planner';
import { coursesIn, parseRule } from '../src/lib/rule';
import { reportLink } from '../src/lib/report';
import { decode, encode } from '../src/lib/share';

const set = (...codes: string[]) => new Set(codes);
const START = 'Fall 2027';

describe('reading official rules', () => {
  it('reads AND, OR and brackets', () => {
    expect(parseRule('(CS 170 or CS_OX 170) and (MATH 111 or MATH_OX 111) or equivalent transfer credit as prerequisites.')).toEqual({
      ok: true,
      rule: { all: [{ any: [{ course: 'CS 170' }, { course: 'CS_OX 170' }] }, { any: [{ course: 'MATH 111' }, { course: 'MATH_OX 111' }] }] },
    });
  });
  it('carries the subject to a bare number and accepts missing spaces', () => {
    expect(parseRule('CS 171 or 171Z or CS_OX 171 or equivalent transfer credit as a prerequisite.')).toEqual({ ok: true, rule: { any: ['CS 171', 'CS 171Z', 'CS_OX 171'].map((course) => ({ course })) } });
    expect(parseRule('(CS224 or MATH_OX111) and CS 253')).toMatchObject({ ok: true, rule: { all: [{ any: [{ course: 'CS 224' }, { course: 'MATH_OX 111' }] }, { course: 'CS 253' }] } });
  });
  it('refuses anything unclear', () => {
    for (const text of ['CS 170 and MATH 111 or MATH 112', 'CS 170 CS_OX170', 'CS 170 and', '(CS 170 or CS 171', 'AP Calculus BC as prerequisite.', 'CS 170 as prerequisite and MATH 111 as co-requisite'])
      expect(parseRule(text).ok, text).toBe(false);
  });
  it('treats an empty field as no listed prerequisite', () => expect(parseRule('')).toEqual({ ok: true, rule: null }));
});

describe('course data', () => {
  it('has a source and date for every listed course, and names only known courses', () => {
    for (const c of courses) {
      expect(c.checked).toMatch(/^\d{4}-\d\d-\d\d$/);
      if (c.listed) { expect(c.source?.url).toMatch(/^https:\/\/(atlas|college\.catalog)\.emory\.edu\//); expect(c.title && c.credits).toBeTruthy(); }
      if (c.check) expect(c.rule).toBeNull();
      for (const code of coursesIn(c.rule)) expect(byCode.has(code), code).toBe(true);
    }
  });
  it('has no cycles', () => {
    const visit = (code: string, trail: string[]): void => {
      expect(trail).not.toContain(code);
      coursesIn(courseOf(code).rule).forEach((c) => visit(c, [...trail, code]));
    };
    courses.forEach((c) => visit(c.code, []));
  });
  it('keeps unclear courses unclear', () => {
    for (const code of ['MATH 250', 'CS 385', 'CS 485', 'CS 453', 'CS_OX 224', 'MATH 275']) expect(courseOf(code).check, code).toBeTruthy();
  });
});

describe('what can I take', () => {
  it('starts with courses that have no prerequisite', () => {
    expect(stateOf('CS 170', set())).toBe('ready');
    expect(stateOf('CS 171', set())).toBe('locked');
    expect(stateOf('CS 170', set('CS 170'))).toBe('done');
    expect(stateOf('CS 485', set())).toBe('check');
  });
  it('needs every AND part', () => {
    expect(stateOf('CS 350', set('CS 253'))).toBe('locked');
    expect(stateOf('CS 350', set('CS 253', 'CS 255'))).toBe('ready');
  });
  it('says exactly what is missing', () => {
    expect(missing(courseOf('CS 350').rule, set('CS 253'))).toEqual({ course: 'CS 255' });
    expect(missing(courseOf('CS 224').rule, set('CS 170'))).toEqual({ any: [{ course: 'MATH 111' }, { course: 'MATH_OX 111' }] });
    expect(missing(courseOf('CS 224').rule, set('CS 170', 'MATH 111'))).toBeNull();
    expect(sayRule(missing(courseOf('CS 224').rule, set())!)).toBe('(CS 170 or Oxford CS 170) and (MATH 111 or Oxford MATH 111)');
  });
  it('does not assume an Oxford course counts where the rule does not name it', () => {
    expect(stateOf('CS 315', set('CS_OX 253'))).toBe('ready');
    expect(stateOf('CS 377', set('CS_OX 253'))).toBe('check');
  });
  it('lists what a course unlocks', () => {
    expect(unlockedBy('CS 171', set('CS 170'))).toEqual(expect.arrayContaining(['CS 253', 'CS 255', 'CS 329']));
    expect(unlockedBy('CS 253', set('CS 170', 'CS 171'))).not.toContain('CS 350');
  });
});

describe('shortest path', () => {
  it('finds the fewest courses, in order', () => {
    const p = shortestPath('CS 350', set());
    expect(p.steps).toEqual([['CS 170'], ['CS 171'], ['CS 253', 'CS 255'], ['CS 350']]);
  });
  it('uses what is already done', () => {
    expect(shortestPath('CS 350', set('CS 171', 'CS 253')).courses).toEqual(['CS 255', 'CS 350']);
    expect(shortestPath('CS 350', set('CS 350')).courses).toEqual([]);
  });
  it('takes the cheaper alternative', () => {
    expect(shortestPath('CS 463', set()).courses).toEqual(['MATH 111', 'MATH 221', 'CS 463']);
    expect(shortestPath('CS 371W', set()).courses).not.toContain('CS 334');
  });
  it('flags steps whose own rule is unclear', () => {
    expect(shortestPath('MATH 347', set()).unverified).toEqual(['MATH 250']);
    expect(shortestPath('CS 480', set()).unverified).toEqual(['ECON 320']);
  });
  it('reaches every listed course', () => {
    for (const c of courses.filter((x) => x.listed)) expect(shortestPath(c.code, set()).courses.at(-1)).toBe(c.code);
  });
});

describe('degrees', () => {
  it('match the department pages in size', () => {
    expect(DEGREES.BA.slots).toHaveLength(14);
    expect(DEGREES.BS.slots).toHaveLength(18);
  });
  const filled = (d: Degree, ...codes: string[]) => auditDegree(d, codes).filter((s) => s.course).map((s) => s.course);
  it('uses each course once and finds the best assignment', () => {
    expect(filled('BA', 'CS 325', 'CS 334', 'CS 377', 'CS 329')).toHaveLength(3);
    expect(filled('BA', 'CS 312', 'CS 441', 'CS 325')).toHaveLength(3);
  });
  it('allows only one Math substitute in the BS and none in the BA', () => {
    expect(filled('BS', 'MATH 315', 'MATH 346', 'MATH 361')).toHaveLength(1);
    expect(filled('BA', 'MATH 315')).toHaveLength(0);
  });
  it('does not use one course for two slots', () => expect(filled('BA', 'CS 325')).toEqual(['CS 325']));
  it('never counts CS 323 or directed research as an elective', () => {
    expect(filled('BA', 'CS 323', 'CS 497R', 'CS 495A')).toHaveLength(0);
    expect(filled('BS', 'CS 323')).toHaveLength(0);
  });
  it('separates 300 and 400 level in the BS', () => expect(filled('BS', 'CS 441', 'CS 442', 'CS 443', 'CS 444')).toHaveLength(3));
});

describe('semester plans', () => {
  for (const degree of ['BA', 'BS'] as const) {
    it(`drafts a complete ${degree} with no warnings`, () => {
      const plan = draftPlan(degree, set(), START);
      expect(checkPlan(plan, set())).toEqual([]);
      expect(auditDegree(degree, plan.flatMap((s) => s.courses)).every((s) => s.course)).toBe(true);
      expect(Math.max(...plan.map((s) => s.courses.length))).toBeLessThanOrEqual(3);
      expect(plan.length).toBeLessThanOrEqual(8);
    });
  }
  it('does not schedule finished courses, or Atlanta copies of Oxford ones', () => {
    const all = [...chooseCourses('BS', set('CS_OX 170', 'CS_OX 171', 'CS_OX 253', 'MATH 111'))];
    for (const code of ['CS 170', 'CS 171', 'CS 253', 'MATH 111']) expect(all).not.toContain(code);
  });
  it('warns when a move breaks a prerequisite', () => {
    const plan = [{ term: 'Fall 2027', courses: ['CS 170'] }, { term: 'Spring 2028', courses: ['CS 171'] }];
    expect(checkPlan(plan, set())).toEqual([]);
    expect(checkPlan(moveCourse(plan, 'CS 171', 0), set())).toMatchObject([{ course: 'CS 171', kind: 'prerequisite', sameTerm: ['CS 170'] }]);
  });
  it('warns about repeats and single-season listings', () => {
    expect(checkPlan([{ term: 'Fall 2027', courses: ['CS 170'] }], set('CS 170'))).toMatchObject([{ kind: 'repeat' }]);
    expect([...seasonsFor('CS 452')]).toEqual(['Spring']);
    expect(checkPlan([{ term: 'Fall 2027', courses: ['CS 452'] }], set('CS 350'))).toMatchObject([{ kind: 'season' }]);
  });
  it('steps through terms', () => { expect(nextTerm('Fall 2027')).toBe('Spring 2028'); expect(nextTerm('Spring 2028')).toBe('Fall 2028'); });
  it('includes summers only when asked', () => {
    expect(nextTerm('Spring 2028', true)).toBe('Summer 2028');
    expect(nextTerm('Summer 2028', true)).toBe('Fall 2028');
    expect(nextTerm('Summer 2028')).toBe('Fall 2028');
    expect(addSemester([{ term: 'Fall 2028', courses: [] }, { term: 'Spring 2028', courses: [] }], 'Summer 2028').map((s) => s.term)).toEqual(['Spring 2028', 'Summer 2028', 'Fall 2028']);
  });
  it('puts a course in summer only with an official summer record', () => {
    expect(seasonFits('CS 170', 'Summer 2027')).toBe(true);
    expect(seasonFits('CS 253', 'Summer 2027')).toBe(false);
    for (const degree of ['BA', 'BS'] as const) {
      const plan = draftPlan(degree, set(), 'Summer 2027', 3, true);
      expect(checkPlan(plan, set())).toEqual([]);
      expect(plan[0]).toMatchObject({ term: 'Summer 2027' });
      expect(plan[0]!.courses).toContain('CS 170');
    }
  });
});

describe('share links', () => {
  it('survive a round trip', () => {
    const state = { done: ['CS 170', 'CS_OX 171', 'MATH 112Z'], target: 'CS 371W', degree: 'BA' as const, plan: [{ term: 'Fall 2027', courses: ['CS 253'] }, { term: 'Summer 2028', courses: ['CS 171'] }] };
    expect(decode(`#${encode(state)}`)).toEqual(state);
  });
  it('ignore junk, unknown courses and duplicates', () => {
    expect(decode('#done=CS-170.CS-170.CS-999.<script>&to=x&degree=PhD&plan=Winter2027:CS-171~Fall2027:CS-253~Spring2028:CS-253'))
      .toEqual({ done: ['CS 170'], target: null, degree: 'BS', plan: [{ term: 'Fall 2027', courses: ['CS 253'] }, { term: 'Spring 2028', courses: [] }] });
  });
});

describe('what does this unlock', () => {
  it('names what else each opened course needs', () => {
    const after = Object.fromEntries(opens('CS 253').map((o) => [o.code, o.also]));
    expect(after['CS 377']).toBeNull();
    expect(after['CS 350']).toEqual({ course: 'CS 255' });
    expect(after['CS 325']).toEqual({ any: [{ course: 'CS 224' }, { course: 'CS_OX 224' }] });
    expect(after['CS 452']).toBeUndefined(); // two steps away
    expect(opens('CS 452')).toEqual([]);
  });
  it('puts direct links first, then one more step at a time, with no repeats', () => {
    const steps = stepsAfter('CS 253');
    expect(steps[0]).toEqual(opens('CS 253').map((o) => o.code));
    expect(steps[1]).toEqual(expect.arrayContaining(['CS 452', 'CS 424', 'CS 442']));
    expect(new Set(steps.flat()).size).toBe(steps.flat().length);
    expect(stepsBefore('CS 350').slice(0, 2)).toEqual([['CS 253', 'CS 255'], ['CS 171', 'CS 171Z', 'CS_OX 171']]);
    expect(stepsBefore('CS 170')).toEqual([]);
  });
  it('shows every reachable course once, at its true distance, in both directions', () => {
    // Shortest distances between all pairs, by relaxing every link until nothing improves.
    const codes = courses.map((c) => c.code), dist = new Map(codes.map((c) => [c, new Map([[c, 0]])]));
    for (let changed = true; changed;) {
      changed = false;
      for (const to of codes) for (const via of coursesIn(courseOf(to).rule)) for (const reach of dist.values()) {
        const d = (reach.get(via) ?? Infinity) + 1;
        if (d < (reach.get(to) ?? Infinity)) { reach.set(to, d); changed = true; }
      }
    }
    const flat = (layers: string[][]) => layers.flatMap((l, i) => l.map((c) => `${c} ${i + 1}`)).sort();
    for (const code of codes) {
      expect(flat(stepsAfter(code)), code).toEqual([...dist.get(code)!].filter(([, d]) => d).map(([c, d]) => `${c} ${d}`).sort());
      expect(flat(stepsBefore(code)), code).toEqual(codes.filter((c) => c !== code && dist.get(c)!.has(code)).map((c) => `${c} ${dist.get(c)!.get(code)}`).sort());
    }
  });
  it('never claims a link to a course whose rule is unclear', () => {
    for (const c of courses) for (const code of stepsAfter(c.code).flat()) expect(courseOf(code).check, code).toBeNull();
  });
});

describe('reporting a wrong prerequisite', () => {
  it('fills in the course, our rule and its source, for every course', () => {
    for (const c of courses) {
      const url = new URL(reportLink(c.code)), body = url.searchParams.get('body')!;
      expect(url.origin + url.pathname).toBe('https://github.com/dannyc7765/course-planner/issues/new');
      expect([...url.searchParams.keys()]).toEqual(['title', 'body']);
      if (c.source) expect(body).toContain(c.source.url);
      expect(body).toContain(c.check ?? (c.rule ? sayRule(c.rule) : 'None listed'));
      expect(url.href.length).toBeLessThan(4000);
    }
    expect(new URL(reportLink('CS 350')).searchParams.get('title')).toBe('Wrong prerequisite: CS 350');
    expect(new URL(reportLink('CS 350')).searchParams.get('body')).toContain('CS 253 and CS 255');
  });
});
