import { coursesIn, parseRule } from '../../src/lib/rule.ts';
import { ATLAS } from './atlas.mjs';
const RANK = { cs: 0, math: 1, oxford: 2, other: 3 };
const TOPIC = /^CS (185|285|385|485W?)$/;
const kindOf = (code) => { const s = code.split(' ')[0]; return s.endsWith('_OX') ? 'oxford' : s === 'CS' ? 'cs' : s === 'MATH' ? 'math' : 'other'; };
const sort = (list) => list.sort((x, y) => RANK[x.kind] - RANK[y.kind] || x.code.localeCompare(y.code));

/** Nightly catalog update: refresh catalog facts and leave everything read from Atlas alone. */
export function applyCatalog(data, catalog) {
  return { ...data, courses: data.courses.map((c) => {
    const now = catalog[c.code];
    if (!now) return c;
    const next = { ...c, catalog: now };
    if (c.catalog && now.title !== c.catalog.title) next.title = now.title;
    if (c.catalog && now.credits !== c.catalog.credits && now.credits) next.credits = [now.credits, now.credits];
    return next;
  }) };
}

/** Full update from Atlas and the catalog together. */
export function applyAtlas(data, { terms, searched, records }, catalog, checked) {
  const old = new Map(data.courses.map((c) => [c.code, c])), courses = {};
  const add = (code) => {
    const a = records[code], c = catalog[code] ?? null, before = old.get(code), kind = kindOf(code), topic = TOPIC.test(code);
    const history = (before?.terms ?? []).filter((t) => !searched.includes(t));
    const listed = terms.map((t) => t.name).filter((t) => history.includes(t) || a?.terms.includes(t));
    // Not in any searched term: keep what is already stored, with its original date.
    if (!a && before) { courses[code] = { ...before, terms: listed, catalog: c ?? before.catalog }; return; }
    const consent = Boolean(a?.consent || c?.consent);
    let rule = null, check = null;
    if (!a && !c) check = 'An official rule names this course, but it has no listing in the Atlas terms checked.';
    else if (topic) check = 'Prerequisites depend on the topic offered that term.';
    else if (consent) check = 'Department consent is required.';
    else if (!a) check = 'It has no listing in the Atlas terms checked, so its rule could not be read.';
    else if (kind === 'other') check = 'This course is outside CS and Math, so its own prerequisites are not tracked here.';
    // Atlas's text for MATH 111 is an exclusion ("students completing MATH 119 cannot enroll"), not a prerequisite.
    else if (!(code === 'MATH 111' && /^Students completing MATH 119 or equivalent cannot enroll for MATH 111\./.test(a.rule))) {
      const parsed = parseRule(a.rule);
      if (!parsed.ok) check = parsed.reason;
      else if (!parsed.rule && a.notesMentionPrereq) check = 'Prerequisites appear only in the class notes.';
      else if (kind === 'cs' && c && Boolean(c.ruleId) !== Boolean(parsed.rule)) check = 'Atlas and the catalog disagree on whether this course has a prerequisite.';
      else rule = parsed.rule;
    }
    const hours = (a?.hours || String(c?.credits ?? '')).split('-').map(Number).filter(Boolean);
    const term = terms.find((t) => t.code === a?.term);
    courses[code] = {
      code, title: (topic || /^CS (130R|190)$/.test(code)) && c ? c.title : (a?.title ?? c?.title ?? 'Named in an official rule'),
      credits: hours.length ? [Math.min(...hours), Math.max(...hours)] : null, kind, listed: Boolean(a || c), rule, check, consent, terms: listed,
      source: a ? { name: `Course Atlas, ${term.name}`, url: `${ATLAS}/?keyword=${encodeURIComponent(code)}&srcdb=${a.term}` } : c ? { name: 'Emory College Catalog', url: c.url } : null,
      catalog: c, checked,
    };
  };
  new Set([...Object.keys(records), ...Object.keys(catalog), ...old.keys()]).forEach(add);
  for (const code of Object.keys(courses)) for (const named of coursesIn(courses[code].rule)) if (!courses[named]) add(named);
  return { terms, courses: sort(Object.values(courses)) };
}
