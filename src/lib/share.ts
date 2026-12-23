/** The whole state lives in the address after "#", which browsers never send to a server. */
import { byCode } from './catalog';
import type { Degree, Plan } from './planner';

export interface Shared { done: string[]; target: string | null; degree: Degree; plan: Plan | null }

const pack = (code: string) => code.replace(' ', '-');
const unpack = (text: string) => {
  const code = text.replace('-', ' ');
  return byCode.has(code) ? code : null;
};
const list = (text: string | null, seen = new Set<string>()) =>
  (text ?? '').split('.').map(unpack).filter((c): c is string => c !== null && !seen.has(c) && Boolean(seen.add(c)));

export function encode(s: Shared): string {
  const q: string[] = [];
  if (s.done.length) q.push(`done=${s.done.map(pack).join('.')}`);
  if (s.target) q.push(`to=${pack(s.target)}`);
  if (s.degree !== 'BS') q.push(`degree=${s.degree}`);
  if (s.plan?.length) q.push(`plan=${s.plan.map((t) => `${t.term.replace(' ', '')}:${t.courses.map(pack).join('.')}`).join('~')}`);
  return q.join('&');
}

export function decode(hash: string): Shared {
  const q = new URLSearchParams(hash.replace(/^#/, '').slice(0, 6000));
  const seen = new Set<string>();
  const terms = (q.get('plan') ?? '').split('~').slice(0, 24).flatMap((part) => {
    const m = /^(Fall|Spring|Summer)(20\d\d):(.*)$/.exec(part);
    return m ? [{ term: `${m[1]} ${m[2]}`, courses: list(m[3]!, seen) }] : [];
  });
  return {
    done: list(q.get('done')),
    target: unpack(q.get('to') ?? ''),
    degree: q.get('degree') === 'BA' ? 'BA' : 'BS',
    plan: terms.length ? terms : null,
  };
}
