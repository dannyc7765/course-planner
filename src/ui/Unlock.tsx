import { useEffect, useRef, useState } from 'react';
import { courseOf } from '../lib/catalog';
import { opens, sayCode, sayRule, stepsAfter, stepsBefore } from '../lib/planner';
import { sayPrerequisite } from '../lib/report';
import { credits, findCourses, ReportLink, RuleTree, SourceLinks } from './bits';

const SHOWN = 8;
type Pick = (code: string) => void;

/** One course at a time: what it needs on the left, what it opens on the right. */
export function Unlock({ done }: { done: ReadonlySet<string> }) {
  const [query, setQuery] = useState('');
  const [code, setCode] = useState<string | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const found = query.trim() ? findCourses(query) : [];
  const pick = (next: string) => { setCode(next); setQuery(''); };
  // The pressed button is gone after a pick, so move on to the course it opened.
  useEffect(() => { if (code) title.current?.focus(); }, [code]);

  return (
    <section id="unlock" className="unlock no-print" aria-labelledby="unlock-title">
      <h2 id="unlock-title">What does this unlock?</h2>
      <form role="search" aria-label="Unlock search" onSubmit={(e) => { e.preventDefault(); if (found[0]) pick(found[0].code); }}>
        <input ref={search} type="search" aria-label="Find a course" placeholder="Course number or title" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
        {!code && !query && <p className="try">Try {['CS 171', 'CS 253', 'MATH 221'].map((c) => <button key={c} type="button" className="quiet" onClick={() => pick(c)}>{c}</button>)}</p>}
      </form>
      <p className="sr" role="status">{query.trim() && `${found.length} ${found.length === 1 ? 'course matches' : 'courses match'}.`}</p>
      {query.trim() && (found.length ? <ul className="found">
        {found.slice(0, SHOWN).map((c) => <li key={c.code}><button type="button" onClick={() => pick(c.code)}><b>{sayCode(c.code)}</b> {c.title}</button></li>)}
        {found.length > SHOWN && <li className="note">{found.length - SHOWN} more. Keep typing to narrow it down.</li>}
      </ul> : <p className="note">Nothing matches “{query}”. This site covers CS and the Math courses CS students use.</p>)}
      {code && <div className="links">
        <div className="links-head">
          <h3 ref={title} tabIndex={-1}>{sayCode(code)} {courseOf(code).title} <span className="dim">{credits(courseOf(code))}</span></h3>
          <button type="button" className="quiet" aria-label="Close unlock results" onClick={() => { setCode(null); search.current?.focus(); }}>Close</button>
        </div>
        <Before key={`b${code}`} code={code} done={done} onPick={pick} />
        <After key={`a${code}`} code={code} onPick={pick} />
      </div>}
    </section>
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
      <h4>Opens <span className="count">{direct.length}</span></h4>
      {direct.length ? <ul className="rows">
        {direct.map((o) => <Stop key={o.code} code={o.code} onPick={onPick}>{o.also ? <><b>Also needs:</b> {sayRule(o.also)}</> : 'No other course needed.'}</Stop>)}
      </ul> : <p>No readable rule names this course.</p>}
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
