import { useCallback, useEffect, useMemo, useState } from 'react';
import { atlasChecked, atlasLink, catalogChecked, courseOf, courses, openTerms, terms, type Course, type Kind, type Term } from '../lib/catalog';
import { count, counting, excluded } from '../lib/count';
import { counterpart, draftPlan, missing, sayCode, sayRule, shortestPath, stateOf, unlockedBy, withCounterparts, type Degree, type Plan } from '../lib/planner';
import type { Rule } from '../lib/rule';
import { decode, encode } from '../lib/share';
import { Board, Mark, STATE_WORDS } from './Board';
import { Planner } from './Planner';

const LISTED = courses.filter((c) => c.listed);
const TARGETS = LISTED.filter((c) => c.kind === 'cs' || c.kind === 'math');
const GROUPS: [Kind, string][] = [['cs', 'Computer Science'], ['math', 'Math'], ['oxford', 'Oxford College'], ['other', 'Other']];
const credits = (c: Course) => (!c.credits ? '' : c.credits[0] === c.credits[1] ? `${c.credits[0]} cr` : `${c.credits[0]}–${c.credits[1]} cr`);
const byList = (codes: string[]) => codes.map(sayCode).join(', ');

export function App() {
  const [first] = useState(() => decode(location.hash));
  const [done, setDone] = useState<ReadonlySet<string>>(() => new Set(first.done));
  const [target, setTarget] = useState(first.target);
  const [degree, setDegree] = useState<Degree>(first.degree);
  const [plan, setPlan] = useState<Plan | null>(first.plan);
  const [selected, setSelected] = useState<string | null>(null);
  const [termName, setTermName] = useState(openTerms[0]?.name ?? '');
  const [onlyListed, setOnlyListed] = useState(false);
  const [said, setSaid] = useState('');
  const [copied, setCopied] = useState(false);

  const hash = encode({ done: [...done], target, degree, plan });
  useEffect(() => { history.replaceState(null, '', hash ? `#${hash}` : location.pathname + location.search); }, [hash]);
  useEffect(() => {
    // Someone pasted another share link into this tab.
    const read = () => { const s = decode(location.hash); setDone(new Set(s.done)); setTarget(s.target); setDegree(s.degree); setPlan(s.plan); };
    addEventListener('hashchange', read);
    return () => removeEventListener('hashchange', read);
  }, []);

  const credit = useMemo(() => withCounterparts(done), [done]);
  const path = useMemo(() => (target ? shortestPath(target, done) : null), [target, done]);
  const onPath = useMemo(() => new Set(path?.courses), [path]);

  const toggle = useCallback((code: string) => {
    const next = new Set(done);
    if (next.delete(code)) setSaid(`${sayCode(code)} is no longer marked completed.`);
    else {
      next.add(code);
      const opened = unlockedBy(code, done);
      setSaid(`${sayCode(code)} completed. ${opened.length ? `Unlocks ${byList(opened)}.` : 'Nothing new unlocked.'}`);
      setPlan((p) => p && p.map((s) => ({ ...s, courses: s.courses.filter((c) => c !== code) })));
    }
    setDone(next);
  }, [done]);

  async function share() {
    try { await navigator.clipboard.writeText(location.href); setCopied(true); setTimeout(() => setCopied(false), 2500); }
    catch { prompt('Copy this link', location.href); }
  }
  function draft(start: string, perTerm: number, summers: boolean) {
    setPlan(draftPlan(degree, done, start, perTerm, summers));
    count('plan-created');
  }

  const open = LISTED.filter((c) => (c.kind === 'cs' || c.kind === 'math') && !credit.has(c.code)).map((c) => ({ c, state: stateOf(c.code, done) }));
  const term = openTerms.find((t) => t.name === termName) ?? null;
  const allReady = open.filter((o) => o.state === 'ready');
  const ready = term && onlyListed ? allReady.filter((o) => o.c.terms.includes(term.name)) : allReady;
  const locked = open.filter((o) => o.state === 'locked'), unsure = open.filter((o) => o.state === 'check');

  return (
    <>
      <a className="skip" href="#next" onClick={(e) => { e.preventDefault(); document.getElementById('next')!.focus(); }}>Skip the map</a>
      <header className="top">
        <div>
          <h1>Switchboard</h1>
          <p>Unofficial Emory CS course planner. Not run or endorsed by Emory University.</p>
          <p className="checked">Last checked {day(catalogChecked < atlasChecked ? catalogChecked : atlasChecked)}{catalogChecked !== atlasChecked && ` (catalog ${day(catalogChecked)})`}</p>
        </div>
        <div className="actions no-print">
          <button type="button" onClick={share}>{copied ? 'Link copied' : 'Copy share link'}</button>
          <button type="button" onClick={() => print()}>Print</button>
          <Theme />
        </div>
      </header>

      <main>
        <section className="console" aria-labelledby="map-title">
          <Picker done={done} onToggle={toggle} onClear={() => { setDone(new Set()); setSaid('Cleared all completed courses.'); }} />
          <div className="panel no-print">
            <div className="panel-head">
              <h2 id="map-title">Mark what you’ve finished. The board lights what’s next.</h2>
              <ul className="legend" aria-label="Key">
                {(['done', 'ready', 'locked'] as const).map((s) => <li key={s}><Mark state={s} />{{ done: 'Completed', ready: 'Can take next', locked: 'Locked' }[s]}</li>)}
                <li><svg width="26" height="8" aria-hidden="true"><path className="track optional" d="M0 4H26" /></svg>One of several options</li>
              </ul>
            </div>
            <Board done={done} credit={credit} selected={selected} path={onPath} onSelect={(c) => setSelected(selected === c ? null : c)} onToggle={toggle} />
            <Details code={selected} done={done} credit={credit} onToggle={toggle} onClose={() => setSelected(null)}
              onTarget={(c) => { setTarget(c); document.getElementById('path')?.scrollIntoView(); }} />
          </div>
        </section>
        <p className="sr" role="status">{said}</p>

        <section id="next" tabIndex={-1} aria-labelledby="next-title" className="split">
          <div>
            <h2 id="next-title">You can take next <span className="count">{ready.length}</span></h2>
            <div className="semester no-print">
              <label className="field">Semester
                <select value={termName} onChange={(e) => setTermName(e.target.value)}>
                  {openTerms.map((t) => <option key={t.code}>{t.name}</option>)}
                  <option value="">Any</option>
                </select>
              </label>
              {term && <label className="tick"><input type="checkbox" checked={onlyListed} onChange={(e) => setOnlyListed(e.target.checked)} />Only courses listed for {term.name}</label>}
            </div>
            <ul className="rows">
              {ready.map(({ c }) => <Row key={c.code} c={c} state="ready" onToggle={toggle} term={term}>{c.rule ? null : 'No prerequisite listed'}</Row>)}
            </ul>
            <p className="note">You meet the listed prerequisites for these. “Listed for” means Atlas showed the course for that semester on {day(atlasChecked)}. Sections and seats change, so check Atlas before you plan around one.</p>
          </div>
          <div>
            <h2>Locked <span className="count">{locked.length}</span></h2>
            <ul className="rows">
              {locked.filter((o) => o.c.kind === 'cs').map(({ c }) => <Row key={c.code} c={c} state="locked" onToggle={toggle}><Gap rule={missing(c.rule, done)!} /></Row>)}
            </ul>
            <details className="unsure">
              <summary>Locked Math courses <span className="count">{locked.filter((o) => o.c.kind === 'math').length}</span></summary>
              <ul className="rows">
                {locked.filter((o) => o.c.kind === 'math').map(({ c }) => <Row key={c.code} c={c} state="locked" onToggle={toggle}><Gap rule={missing(c.rule, done)!} /></Row>)}
              </ul>
            </details>
            <details className="unsure">
              <summary>Check with your advisor <span className="count">{unsure.length}</span></summary>
              <ul className="rows">
                {unsure.map(({ c }) => <Row key={c.code} c={c} state="check" onToggle={toggle}>{c.check ?? `The rule names ${sayRule(missing(c.rule, done)!)}, not the version you took.`}</Row>)}
              </ul>
            </details>
          </div>
        </section>

        <section id="path" aria-labelledby="path-title" className={target ? '' : 'no-print'}>
          <h2 id="path-title">Shortest path to a course</h2>
          <label className="field no-print">Target course
            <select value={target ?? ''} onChange={(e) => setTarget(e.target.value || null)}>
              <option value="">Choose a course</option>
              {TARGETS.map((c) => <option key={c.code} value={c.code}>{c.code} {c.title}</option>)}
            </select>
          </label>
          {path && target && (path.courses.length === 0 ? <p>You have already completed {target}.</p> : <>
            <p>{path.courses.length === 1 ? `You can take ${target} next.` : `${path.courses.length} courses over at least ${path.steps.length} semesters, ending with ${target}.`}</p>
            <ol className="steps">
              {path.steps.map((step, i) => <li key={step.join()}><span className="step">Semester {i + 1}</span>{step.map((c) => <span key={c} className={`stop${c === target ? ' end' : ''}`}><b>{c}</b> {courseOf(c).title}</span>)}</li>)}
            </ol>
            {path.unverified.length > 0 && <p className="warn">Check {byList(path.unverified)} with your advisor. {path.unverified.map((c) => courseOf(c).check).join(' ')} The real path may be longer.</p>}
          </>)}
        </section>

        <Planner degree={degree} plan={plan} done={done} onDegree={setDegree} onDraft={draft} onPlan={setPlan} />
        <Sources />
      </main>
    </>
  );
}

const Gap = ({ rule }: { rule: Rule }) => <><b>{'any' in rule ? 'Missing one of:' : 'Missing:'}</b> {sayRule(rule)}</>;

const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

/** Shown only when Atlas lists the course for that semester. Silence otherwise: absence is not proof. */
function Listed({ c, term }: { c: Course; term: Term }) {
  if (!c.terms.includes(term.name)) return null;
  return <p className="listed"><b>Listed for {term.name}.</b> <a href={atlasLink(c.code, term)} target="_blank" rel="noreferrer">Sections and open seats in Atlas<span className="sr"> for {c.code}, {term.name}</span></a></p>;
}

function Row({ c, state, onToggle, term, children }: { term?: Term | null; c: Course; state: 'ready' | 'locked' | 'check'; onToggle: (code: string) => void; children: React.ReactNode }) {
  return (
    <li>
      <Mark state={state} />
      <div><span className="code">{c.code}</span> {c.title} <span className="dim">{credits(c)}</span>{children && <p>{children}</p>}{term && <Listed c={c} term={term} />}</div>
      <button type="button" className="quiet no-print" aria-label={`Mark done: ${c.code}`} onClick={() => onToggle(c.code)}>Mark done</button>
    </li>
  );
}

function Picker({ done, onToggle, onClear }: { done: ReadonlySet<string>; onToggle: (code: string) => void; onClear: () => void }) {
  const [query, setQuery] = useState('');
  const words = query.toLowerCase().replace(/([a-z])(\d)/g, '$1 $2').split(/\s+/).filter(Boolean);
  // Courses that exist only inside rules stay reachable by search, so "or MATH 119" can be satisfied.
  const shown = courses.filter((c) => (c.listed || words.length > 0 || done.has(c.code)) && words.every((w) => `${sayCode(c.code)} ${c.title}`.toLowerCase().includes(w)));
  return (
    <div className="picker">
      <div className="picker-head"><h2>Completed <span className="count">{done.size}</span></h2>{done.size > 0 && <button type="button" className="quiet no-print" onClick={onClear}>Clear</button>}</div>
      <p className="print-only">{done.size ? byList([...done].sort()) : 'None marked.'}</p>
      <div className="no-print">
        <input type="search" aria-label="Search courses" placeholder="Search by number or title" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="picker-list" tabIndex={0} role="group" aria-label="Courses">
          {GROUPS.map(([kind, title]) => {
            const items = shown.filter((c) => c.kind === kind);
            return items.length > 0 && <fieldset key={kind}><legend>{title}</legend>
              {items.map((c) => <label key={c.code}><input type="checkbox" checked={done.has(c.code)} onChange={() => onToggle(c.code)} /><span><b>{c.code.replace('_OX', '')}</b> {c.title}</span></label>)}
            </fieldset>;
          })}
          {!shown.length && <p>No course matches “{query}”.</p>}
        </div>
        <p className="note">An S grade counts. For AP or transfer credit, tick the Emory course it counts as.</p>
      </div>
    </div>
  );
}

function RuleTree({ rule, done }: { rule: Rule; done: ReadonlySet<string> }): React.ReactNode {
  if ('course' in rule) return <span className={`chip${done.has(rule.course) ? ' have' : ''}`}>{sayCode(rule.course)}{done.has(rule.course) && <span className="sr"> (completed)</span>}</span>;
  const all = 'all' in rule, parts = all ? rule.all : rule.any;
  return <span className={all ? 'all' : 'any'}>{parts.map((r, i) => <span key={i} className="part">{i > 0 && <i>{all ? 'and' : 'or'}</i>}<RuleTree rule={r} done={done} /></span>)}</span>;
}

function Details({ code, done, credit, onToggle, onTarget, onClose }: { code: string | null; done: ReadonlySet<string>; credit: ReadonlySet<string>; onToggle: (c: string) => void; onTarget: (c: string) => void; onClose: () => void }) {
  if (!code) return <p className="details hint">Tap a lamp to mark a course completed. Tap a course name to see its prerequisites and what it unlocks.</p>;
  const c = courseOf(code);
  const via = !done.has(code) && credit.has(code) ? [...done].find((d) => counterpart(d) === code)! : null;
  const state = via ? 'done' : stateOf(code, done);
  const gap = state === 'locked' ? missing(c.rule, done) : null;
  const opens = done.has(code) ? [] : unlockedBy(code, done);
  return (
    <div className="details open" role="region" aria-label={`${code} details`}>
      <div>
        <h3>{code} {c.title}</h3>
        <p className="state"><Mark state={state} />{`${via ? `covered by ${sayCode(via)}` : STATE_WORDS[state]}, ${credits(c)}`}</p>
        <div className="buttons">
          {!via && <button type="button" className="main" onClick={() => onToggle(code)}>{done.has(code) ? 'Unmark' : 'Mark completed'}</button>}
          <button type="button" onClick={() => onTarget(code)}>Show path</button>
          <button type="button" onClick={onClose}>Close</button>
        </div>
      </div>
      <div>
        <h4>Prerequisites</h4>
        {c.rule ? <RuleTree rule={c.rule} done={done} /> : <p>{c.check ?? 'None listed.'}</p>}
        {gap && <p><Gap rule={gap} /></p>}
        <SourceLinks c={c} />
      </div>
      <div>
        <h4>{done.has(code) || via ? 'Named in the rules for' : 'Finishing it now unlocks'}</h4>
        <p>{done.has(code) || via ? (byList(courses.filter((x) => JSON.stringify(x.rule).includes(`"${code}"`)).map((x) => x.code)) || 'No other course.') : opens.length ? byList(opens) : 'Nothing on its own.'}</p>
        {openTerms.map((t) => <Listed key={t.code} c={c} term={t} />)}
        {c.catalog && c.catalog.offered.length > 0 && <p className="dim">Catalog: typically {c.catalog.offered.join(', ')}</p>}
      </div>
    </div>
  );
}

function SourceLinks({ c }: { c: Course }) {
  return <p className="dim">{c.source && <a href={c.source.url} target="_blank" rel="noreferrer">{c.source.name}</a>}{c.catalog && c.catalog.url !== c.source?.url && <>, <a href={c.catalog.url} target="_blank" rel="noreferrer">Catalog</a></>}, read {c.checked}</p>;
}

function Sources() {
  return (
    <section className="sources" aria-labelledby="sources-title">
      <h2 id="sources-title">Where this comes from</h2>
      <p>Prerequisites come from the public <a href="https://atlas.emory.edu/">Course Atlas</a> and <a href="https://college.catalog.emory.edu/">Emory College Catalog</a>, covering {terms.at(-1)!.name} to {terms[0]!.name}. Where a rule is missing or unclear, the course says “check with your advisor”.</p>
      <p><b>Last checked:</b> catalog {day(catalogChecked)}, Atlas {day(atlasChecked)}. Titles, credits, usual semesters and prerequisite rule numbers are compared with the catalog every night. If anything important changes, the site keeps the old data until a person has reviewed it.</p>
      <p>The <a href="https://computerscience.emory.edu/undergraduate/faqs.html">CS department FAQ</a> says a prerequisite must be finished before the next course starts, not taken alongside it, and that an S grade satisfies a prerequisite. Courses that count toward the degree still need a letter grade.</p>
      <p>Your courses stay in this page’s address and are never sent to a server. The site sets no cookies.{counting && ' It counts page visits and plans created, without your courses or anything that identifies you.'}{counting && excluded && ' This browser is not counted.'} Always confirm your plan with your advisor and Degree Tracker.</p>
      <details className="no-print">
        <summary>All prerequisites and sources</summary>
        <div className="table" tabIndex={0} role="region" aria-label="All prerequisites and sources">
          <table>
            <thead><tr><th>Course</th><th>Prerequisites</th><th>Source</th></tr></thead>
            <tbody>{LISTED.map((c) => <tr key={c.code}><th scope="row">{sayCode(c.code)}<small>{c.title}</small></th><td>{c.check ? `Check with your advisor. ${c.check}` : c.rule ? sayRule(c.rule) : 'None listed'}</td><td><SourceLinks c={c} /></td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

function Theme() {
  const [dark, setDark] = useState(() => (document.documentElement.dataset.theme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark');
  return <button type="button" onClick={() => {
    const next = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch { /* private mode */ }
    setDark(!dark);
  }}>{dark ? 'Light mode' : 'Dark mode'}</button>;
}
