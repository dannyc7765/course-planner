import { useState } from 'react';
import { courseOf, courses } from '../lib/catalog';
import { addSemester, auditDegree, byTerm, checkPlan, DEGREES, moveCourse, nextTerm, seasonOf, seasonsFor, sayCode, sayRule, type Degree, type Plan, type Warning } from '../lib/planner';

interface Props {
  degree: Degree;
  plan: Plan | null;
  done: ReadonlySet<string>;
  onDegree: (d: Degree) => void;
  onDraft: (start: string, perTerm: number, summers: boolean) => void;
  onPlan: (p: Plan) => void;
}
/** The term now starting or the next one. Summers are included. */
const STARTS = (() => {
  const now = new Date(), month = now.getMonth(), year = now.getFullYear();
  let term = month === 0 ? `Spring ${year}` : month <= 4 ? `Summer ${year}` : month <= 7 ? `Fall ${year}` : `Spring ${year + 1}`;
  return Array.from({ length: 5 }, () => { const t = term; term = nextTerm(term, true); return t; });
})();

function explain(w: Warning): string {
  const c = courseOf(w.course);
  if (w.kind === 'repeat') return 'Already completed or planned earlier.';
  if (w.kind === 'season') {
    const seen = [...seasonsFor(w.course)];
    if (seasonOf(w.term) === 'Summer') return 'No official record of a summer offering. Check Atlas.';
    return `Official records show it only in ${seen.join(' and ')}.`;
  }
  if (w.kind === 'check') return w.missing ? `The rule names ${sayRule(w.missing)}. Ask if your version counts.` : `Check with your advisor. ${c.check}`;
  return `Needs ${sayRule(w.missing!)} first.${w.sameTerm?.length ? ` ${w.sameTerm.map(sayCode).join(', ')} can’t be in the same semester.` : ''}`;
}

export function Planner({ degree, plan, done, onDegree, onDraft, onPlan }: Props) {
  const [start, setStart] = useState(STARTS[0]!);
  const [perTerm, setPerTerm] = useState(3);
  const [summers, setSummers] = useState(false);
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [said, setSaid] = useState('');

  const warnings = plan ? checkPlan(plan, done) : [];
  const broken = warnings.filter((w) => w.kind === 'prerequisite');
  const planned = new Set(plan?.flatMap((s) => s.courses));
  const audit = auditDegree(degree, [...done, ...planned]);
  const openSlots = audit.filter((s) => !s.course);
  const addable = courses.filter((c) => c.listed && (c.kind === 'cs' || c.kind === 'math') && !done.has(c.code) && !planned.has(c.code));

  // Every semester missing from the plan, summers included, up to a year past its end.
  const free: string[] = [];
  if (plan) {
    let term = plan[0]?.term ?? start;
    for (let past = 0; past < 3 && free.length < 40; term = nextTerm(term, true)) {
      if (!plan.some((s) => s.term === term)) free.push(term);
      if (byTerm(term, plan.at(-1)?.term ?? start) > 0) past++;
    }
  }

  function change(next: Plan, what: string) {
    onPlan(next);
    const now = checkPlan(next, done).filter((w) => w.kind === 'prerequisite');
    setSaid(`${what} ${now.length ? now.map((w) => `${w.course}: ${explain(w)}`).join(' ') : 'No prerequisite problems.'}`);
  }
  const move = (code: string, to: number) => plan && change(moveCourse(plan, code, to), `Moved ${code} to ${plan[to]!.term}.`);

  return (
    <section id="plan" aria-labelledby="plan-title" className={plan ? '' : 'no-print'}>
      <h2 id="plan-title">Semester plan{plan && <span className="print-only">: {DEGREES[degree].name}</span>}</h2>
      <form className="controls no-print" onSubmit={(e) => { e.preventDefault(); onDraft(start, perTerm, summers); setSaid('Plan drafted.'); }}>
        <fieldset className="switch"><legend>Degree</legend>
          {(['BA', 'BS'] as const).map((d) => <label key={d}><input type="radio" name="degree" checked={degree === d} onChange={() => onDegree(d)} /><span>CS {d}</span></label>)}
        </fieldset>
        <label className="field">Start in<select value={start} onChange={(e) => setStart(e.target.value)}>{STARTS.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label className="field">CS and Math courses per semester<select value={perTerm} onChange={(e) => setPerTerm(Number(e.target.value))}>{[2, 3, 4].map((n) => <option key={n}>{n}</option>)}</select></label>
        <label className="tick"><input type="checkbox" checked={summers} onChange={(e) => setSummers(e.target.checked)} />Use summers</label>
        <button type="submit" className="main">{plan ? 'Draft again' : 'Draft my plan'}</button>
      </form>

      {plan && <>
        <div className={`verdict${broken.length ? ' bad' : ''}`}>
          <b>{broken.length ? `${broken.length} prerequisite ${broken.length === 1 ? 'problem' : 'problems'}` : 'Every prerequisite is met in order.'}</b>
          <span>{openSlots.length ? `${audit.length - openSlots.length} of ${audit.length} degree requirements filled. Still open: ${openSlots.map((s) => s.slot.label).join('; ')}.` : `All ${audit.length} course requirements for the ${DEGREES[degree].name} are filled.`}</span>
        </div>
        <p className="note no-print">Drag a course, or use its Move menu. Electives are only suggestions: remove one and add another.</p>
        <ol className="terms">
          {plan.map((s, i) => {
            const cr = s.courses.reduce((n, c) => n + (courseOf(c).credits?.[0] ?? 0), 0);
            return (
              <li key={s.term} className={over === i ? 'over' : ''}
                onDragOver={(e) => { e.preventDefault(); setOver(i); }} onDragLeave={() => setOver(null)}
                onDrop={(e) => { e.preventDefault(); setOver(null); if (dragged) move(dragged, i); setDragged(null); }}>
                <h3>{s.term} <span className="dim">{cr} cr</span></h3>
                <ul>
                  {s.courses.map((code) => {
                    const mine = warnings.filter((w) => w.course === code && w.term === s.term);
                    return (
                      <li key={code} data-course={code} draggable onDragStart={(e) => { setDragged(code); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', code); }} onDragEnd={() => { setDragged(null); setOver(null); }}
                        className={mine.some((w) => w.kind === 'prerequisite') ? 'bad' : ''}>
                        <b>{code}</b> <span>{courseOf(code).title}</span>
                        {mine.map((w) => <p key={w.kind} className={w.kind === 'prerequisite' ? 'warn' : 'dim'}>{explain(w)}</p>)}
                        <div className="card-actions no-print">
                          <select aria-label={`Move ${code}`} value={i} onChange={(e) => move(code, Number(e.target.value))}>{plan.map((t, k) => <option key={t.term} value={k}>{k === i ? 'Move' : t.term}</option>)}</select>
                          <button type="button" className="quiet" aria-label={`Remove ${code}`} onClick={() => change(moveCourse(plan, code, -1), `Removed ${code}.`)}>Remove</button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <select className="add no-print" aria-label={`Add a course to ${s.term}`} value="" onChange={(e) => change(moveCourse(plan, e.target.value, i), `Added ${e.target.value} to ${s.term}.`)}>
                  <option value="">Add a course</option>
                  {addable.map((c) => <option key={c.code} value={c.code}>{c.code} {c.title}</option>)}
                </select>
              </li>
            );
          })}
          <li className="more no-print">
            <select aria-label="Add a semester" value="" onChange={(e) => { onPlan(addSemester(plan, e.target.value)); setSaid(`Added ${e.target.value}.`); }}>
              <option value="">Add a semester</option>
              {free.map((t) => <option key={t}>{t}</option>)}
            </select>
          </li>
        </ol>
      </>}
      <p className="note">Covers CS and Math requirements from the <a href={DEGREES[degree].url}>{DEGREES[degree].name} page</a>, not general education or total credit hours. A term here is a plan, not a promise that the course is offered.</p>
      <p className="sr" role="status">{said}</p>
    </section>
  );
}
