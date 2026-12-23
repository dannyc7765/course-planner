import { useEffect, useRef, useState } from 'react';
import { byCode, catalogDate, catalogTotal, catalogTotalDate, courseOf, openTerms, atlasLink } from '../lib/catalog';
import { anyFilter, knowsRule, loadCourse, loadIndex, NO_FILTERS, sayCoverage, search, type Catalogue, type CatalogCourse, type Entry, type Filters } from '../lib/explore';
import { opens, sayCode, sayRule, stepsAfter, stepsBefore } from '../lib/planner';
import { sayPrerequisite } from '../lib/report';
import { ReportLink, RuleTree, SourceLinks } from './bits';

const SHOWN = 20;
type Pick = (code: string) => void;
const sayCredits = (k: [number, number] | null) => (!k ? '' : k[0] === k[1] ? `${k[0]} cr` : `${k[0]}–${k[1]} cr`);
const sayDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
const facts = (e: Entry) => [sayCredits(e.credits), ...e.ger, e.offered.length ? `Usually ${e.offered.join(', ').toLowerCase().replace(/fall|spring|summer/g, (s) => s[0]!.toUpperCase() + s.slice(1))}` : ''].filter(Boolean);

/** Every subject in one search. Picking a course shows what it needs and, for CS and Math, what it opens. */
export function Explore({ done }: { done: ReadonlySet<string> }) {
  const [data, setData] = useState<Catalogue | null>(null);
  const [failed, setFailed] = useState(false);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [shown, setShown] = useState(SHOWN);
  const [code, setCode] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null), title = useRef<HTMLHeadingElement>(null);

  // The page paints first. The search index follows straight after.
  const load = () => { setFailed(false); loadIndex().then(setData, () => setFailed(true)); };
  useEffect(load, []);
  // The pressed button is gone after a pick, so move on to the course it opened.
  useEffect(() => { if (code) title.current?.focus(); }, [code]);

  const change = (part: Partial<Filters>) => { setFilters({ ...filters, ...part }); setShown(SHOWN); setCode(null); };
  const active = anyFilter(filters), found = data && active ? search(data.entries, filters) : [];
  const select = (label: string, key: keyof Filters, options: [string, string][]) => (
    <label className="field">{label}
      <select value={filters[key]} onChange={(e) => change({ [key]: e.target.value })}><option value="">Any</option>{options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}</select>
    </label>
  );
  const same = (list: string[] = []) => list.map((x): [string, string] => [x, x]);

  return (
    <section id="search" className="explore no-print" aria-labelledby="search-title">
      <h2 id="search-title">Search Emory College courses</h2>
      <p>See credits, GER and usual semesters. For CS and Math, also see what each course needs and unlocks.</p>
      <form role="search" aria-label="All courses" onSubmit={(e) => { e.preventDefault(); if (filters.query.trim() && found[0]) setCode(found[0].code); }}>
        <input ref={input} type="search" aria-label="Find a course" placeholder="Try calculus, CHEM 150 or film" autoComplete="off" value={filters.query} onChange={(e) => change({ query: e.target.value })} />
        <div className="filters">
          {select('Subject', 'subject', (data?.subjects ?? []).map((s) => [s.code, s.name === s.code ? s.code : `${s.code}, ${s.name}`]))}
          {select('GER', 'ger', same(data?.ger))}
          {select('Credits', 'credits', same([...new Set((data?.entries ?? []).flatMap((e) => e.credits ?? []))].sort((a, b) => a - b).map(String)))}
          {select('Usual semester', 'usual', same(['Fall', 'Spring', 'Summer', 'Irregular']))}
          {active && <button type="button" className="quiet" onClick={() => { change(NO_FILTERS); input.current?.focus(); }}>Clear search</button>}
        </div>
      </form>
      <p className="found-count" role="status">{failed ? 'The course list did not load.' : !data ? (active ? 'Loading courses…' : '') : active && !code ? (found.length ? `${found.length.toLocaleString('en-US')} ${found.length === 1 ? 'course' : 'courses'}` : 'No course matches. Try fewer words or clear a filter.') : ''}</p>
      {failed && <button type="button" onClick={load}>Try again</button>}
      {!code && found.length > 0 && <>
        <ul className="found">
          {found.slice(0, shown).map((e, i) => <li key={`${e.code}-${i}`}><button type="button" onClick={() => setCode(e.code)}><span><b>{sayCode(e.code)}</b> {e.title}</span> <span className="dim">{facts(e).map((f, j) => <span key={f}>{j > 0 && <span className="sr">, </span>}{f}</span>)}</span></button></li>)}
        </ul>
        {found.length > shown && <button type="button" className="more-found" onClick={() => setShown(shown + SHOWN * 2)}>Show more courses</button>}
        {filters.usual && <p className="note">Courses whose catalog page gives no usual semester are left out.</p>}
      </>}
      {data && !code && <p className="note coverage">{sayCoverage(data.total, catalogTotal, sayDay(catalogTotalDate))}</p>}
      {code && <div className="links">
        <div className="links-head">
          <h3 ref={title} tabIndex={-1}>{sayCode(code)} {data?.find.get(code)?.title ?? courseOf(code).title}</h3>
          <button type="button" className="quiet" onClick={() => { setCode(null); input.current?.focus(); }}>{active ? 'Back to results' : 'Close'}</button>
        </div>
        <Course key={code} code={code} done={done} onPick={setCode} />
      </div>}
    </section>
  );
}

function Course({ code, done, onPick }: { code: string; done: ReadonlySet<string>; onPick: Pick }) {
  const [listed, setListed] = useState<CatalogCourse[] | null | 'failed'>(null);
  useEffect(() => { let on = true; loadCourse(code).then((c) => on && setListed(c), () => on && setListed('failed')); return () => { on = false; }; }, [code]);
  const known = knowsRule(code), tracked = byCode.has(code);
  const pages = Array.isArray(listed) ? listed : [];
  return <>
    <div className="facts">
      {listed === null && <p className="dim">Loading details…</p>}
      {listed === 'failed' && <p>The details did not load. Check your connection and pick the course again.</p>}
      {Array.isArray(listed) && !listed.length && <p className="dim">Not in the Emory College catalog. It is shown because a CS or Math rule names it.</p>}
      {pages.map((c) => <dl key={c.id}>
        {pages.length > 1 && <div><dt>Title</dt><dd>{c.title}</dd></div>}
        <div><dt>Credits</dt><dd>{sayCredits(c.credits) || 'Not stated'}</dd></div>
        <div><dt>GER</dt><dd>{c.ger?.replace(/\(\*\)$/, '') ?? 'None listed'}</dd></div>
        <div><dt>Usual semester</dt><dd>{c.offered.join(', ') || 'Not stated'}</dd></div>
        <div><dt>Consent</dt><dd>{c.consent ? 'Required' : 'Not required'}</dd></div>
        <div><dt>Source</dt><dd><a href={`https://college.catalog.emory.edu/courses/${c.id}`} target="_blank" rel="noreferrer">Emory College Catalog</a>, checked {sayDay(catalogDate(c.id))}</dd></div>
      </dl>)}
    </div>
    {known ? <Before code={code} done={done} onPick={onPick} /> : pages.length > 0 && <Elsewhere code={code} page={pages.find((p) => p.prerequisite) ?? pages[0]!} />}
    {tracked && <After code={code} onPick={onPick} />}
  </>;
}

/** Outside CS and Math the catalog says only whether there is a prerequisite, so that is all this says. */
function Elsewhere({ code, page }: { code: string; page: CatalogCourse }) {
  const term = openTerms[0]!;
  return (
    <div className="side">
      <h4>Needs</h4>
      {page.prerequisite
        ? <p><b>Has a prerequisite.</b> <a href={atlasLink(code, term)} target="_blank" rel="noreferrer">See Atlas<span className="sr"> for {code}</span></a></p>
        : <p>The catalog lists no prerequisite. <a href={atlasLink(code, term)} target="_blank" rel="noreferrer">Confirm in Atlas<span className="sr"> for {code}</span></a></p>}
      <ReportLink code={code} about={{ shown: page.prerequisite ? 'Has a prerequisite. See Atlas.' : 'The catalog lists no prerequisite.', source: `Emory College Catalog, https://college.catalog.emory.edu/courses/${page.id}`, read: catalogDate(page.id) }} />
    </div>
  );
}

function Before({ code, done, onPick }: { code: string; done: ReadonlySet<string>; onPick: Pick }) {
  const [more, setMore] = useState(0);
  const c = courseOf(code), layers = stepsBefore(code);
  return (
    <div className="side">
      <h4>Needs</h4>
      {c.rule ? <RuleTree rule={c.rule} done={done} onPick={onPick} /> : <p>{c.check ? sayPrerequisite(code) : 'No prerequisite listed.'}</p>}
      {layers.slice(0, more).map((layer, i) => <Layer key={i} title={i ? `${i + 1} steps before` : 'What those need'} codes={layer} onPick={onPick} />)}
      {more < layers.length && <button type="button" onClick={() => setMore(more + 1)}>Show one step earlier</button>}
      <SourceLinks c={c} />
      <ReportLink code={code} />
    </div>
  );
}

function After({ code, onPick }: { code: string; onPick: Pick }) {
  const [more, setMore] = useState(0);
  const direct = opens(code), layers = stepsAfter(code).slice(1);
  return (
    <div className="side">
      <h4>Unlocks in CS and Math <span className="count">{direct.length}</span></h4>
      {direct.length ? <ul className="rows">
        {direct.map((o) => <Stop key={o.code} code={o.code} onPick={onPick}>{o.also ? <><b>Also needs:</b> {sayRule(o.also)}</> : 'No other course needed.'}</Stop>)}
      </ul> : <p>No readable CS or Math rule names this course.</p>}
      {layers.slice(0, more).map((layer, i) => <Layer key={i} title={`${i + 2} steps away`} codes={layer} onPick={onPick} />)}
      {more < layers.length && <button type="button" onClick={() => setMore(more + 1)}>Show one step further</button>}
      <p className="note">Courses marked “check with your advisor” have no readable rule, so they are not counted here.</p>
    </div>
  );
}

function Layer({ title, codes, onPick }: { title: string; codes: string[]; onPick: Pick }) {
  return <>
    <h5>{title}</h5>
    <ul className="rows">{codes.map((c) => <Stop key={c} code={c} onPick={onPick}>{courseOf(c).rule ? <><b>Needs:</b> {sayRule(courseOf(c).rule!)}</> : courseOf(c).check ? sayPrerequisite(c) : 'No prerequisite listed.'}</Stop>)}</ul>
  </>;
}

function Stop({ code, onPick, children }: { code: string; onPick: Pick; children: React.ReactNode }) {
  return <li><div><button type="button" className="stopname" onClick={() => onPick(code)}><b>{sayCode(code)}</b> {courseOf(code).title}</button><p>{children}</p></div></li>;
}
