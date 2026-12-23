import { courses, type Course } from '../lib/catalog';
import { reportLink, type About } from '../lib/report';
import type { Rule } from '../lib/rule';
import { sayCode } from '../lib/say';

export const credits = (c: Course) => (!c.credits ? '' : c.credits[0] === c.credits[1] ? `${c.credits[0]} cr` : `${c.credits[0]}–${c.credits[1]} cr`);

/** Every word must appear in the course number or title. "cs253" works like "CS 253". */
export function findCourses(query: string): Course[] {
  const words = query.toLowerCase().replace(/([a-z])(\d)/g, '$1 $2').split(/\s+/).filter(Boolean);
  return courses.filter((c) => words.every((w) => `${sayCode(c.code)} ${c.title}`.toLowerCase().includes(w)));
}

export function RuleTree({ rule, done, onPick }: { rule: Rule; done: ReadonlySet<string>; onPick?: (code: string) => void }): React.ReactNode {
  if ('course' in rule) {
    const have = done.has(rule.course), look = `chip${have ? ' have' : ''}`;
    const text = <>{sayCode(rule.course)}{have && <span className="sr"> (completed)</span>}</>;
    return onPick ? <button type="button" className={look} onClick={() => onPick(rule.course)}>{text}</button> : <span className={look}>{text}</span>;
  }
  const all = 'all' in rule, parts = all ? rule.all : rule.any;
  return <span className={all ? 'all' : 'any'}>{parts.map((r, i) => <span key={i} className="part">{i > 0 && <i>{all ? 'and' : 'or'}</i>}<RuleTree rule={r} done={done} onPick={onPick} /></span>)}</span>;
}

export function SourceLinks({ c }: { c: Course }) {
  return <p className="dim">{c.source && <><a href={c.source.url} target="_blank" rel="noreferrer">{c.source.name}</a>{c.catalog && c.catalog.url !== c.source.url && <>, <a href={c.catalog.url} target="_blank" rel="noreferrer">Catalog</a></>}, </>}read {c.checked}</p>;
}

export function ReportLink({ code, about }: { code: string; about?: About }) {
  return <p className="dim no-print"><a href={reportLink(code, about)} target="_blank" rel="noreferrer">Report a wrong prerequisite<span className="sr"> for {sayCode(code)}</span></a> (public, on GitHub)</p>;
}
