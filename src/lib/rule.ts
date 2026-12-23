/** A prerequisite rule. `null` means the official record lists no prerequisite. */
export type Rule = { course: string } | { all: Rule[] } | { any: Rule[] };

export type ParseResult =
  | { ok: true; rule: Rule | null }
  | { ok: false; reason: string };

// Any subject code, so other departments' rules can be read too. "or 171Z" is not a subject called OR.
const CODE = /\b(?!AND\b|OR\b|AND\d|OR\d)([A-Z]{2,9}?)(_OX)?\s?(\d{3}[A-Z]{0,2})\b/g;

/**
 * Turn an Atlas restriction sentence into an AND/OR tree.
 * Deliberately strict: anything it cannot read with certainty is refused,
 * so an unclear rule becomes "check with your advisor" and never a guess.
 */
export function parseRule(raw: string): ParseResult {
  let text = raw.replace(/&amp;|&/g, ' and ').replace(/\s+/g, ' ').trim();
  if (!text) return { ok: true, rule: null };
  if (/co-?requisite/i.test(text)) return { ok: false, reason: 'The rule includes a co-requisite.' };

  text = text
    .replace(/^this course requires /i, '')
    .replace(/,? or equivalent transfer credit/i, '')
    .replace(/ as (an? )?prerequisites?\.?$/i, '')
    .replace(/\.$/, '')
    .toUpperCase()
    .replace(/\[/g, '(')
    .replace(/\]/g, ')');

  const tokens: string[] = [];
  // "CS 171 or 171Z": a bare number takes the subject written before it.
  let subject = '';
  const spaced = text.replace(CODE, (_m, s: string, ox: string | undefined, n: string) => ` ${s}${ox ?? ''}~${n} `);
  for (const word of spaced.replace(/([()])/g, ' $1 ').split(/\s+/).filter(Boolean)) {
    if (word === '(' || word === ')' || word === 'AND' || word === 'OR') tokens.push(word);
    else if (/^[A-Z]+(_OX)?~\d{3}[A-Z]{0,2}$/.test(word)) {
      subject = word.split('~')[0]!;
      tokens.push(word.replace('~', ' '));
    } else if (/^\d{3}[A-Z]{0,2}$/.test(word) && subject) tokens.push(`${subject} ${word}`);
    else return { ok: false, reason: 'The rule is not a plain list of courses.' };
  }

  let at = 0;
  const bad = (reason: string): never => { throw new Error(reason); };
  function group(): Rule {
    const parts = [atom()];
    let op = '';
    while (tokens[at] === 'AND' || tokens[at] === 'OR') {
      const next = tokens[at++]!;
      if (op && op !== next) bad('The rule mixes "and" and "or" without brackets.');
      op = next;
      parts.push(atom());
    }
    if (parts.length === 1) return parts[0]!;
    return op === 'AND' ? { all: parts } : { any: parts };
  }
  function atom(): Rule {
    const token = tokens[at++];
    if (token === '(') {
      const inner = group();
      if (tokens[at++] !== ')') bad('The brackets in the rule do not match.');
      return inner;
    }
    if (!token || token === ')' || token === 'AND' || token === 'OR') return bad('The rule is incomplete.');
    return { course: token };
  }
  try {
    const rule = group();
    if (at !== tokens.length) bad('The rule is missing an "and" or "or".');
    return { ok: true, rule };
  } catch (error) {
    return { ok: false, reason: (error as Error).message };
  }
}

export function coursesIn(rule: Rule | null): string[] {
  if (!rule) return [];
  if ('course' in rule) return [rule.course];
  return ('all' in rule ? rule.all : rule.any).flatMap(coursesIn);
}
