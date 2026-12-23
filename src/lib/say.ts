import type { Rule } from './rule.ts';

export const sayCode = (code: string) => (code.includes('_OX') ? `Oxford ${code.replace('_OX', '')}` : code);

/** "CS 253 and (CS 224 or Oxford CS 224)" */
export function sayRule(rule: Rule, nested = false): string {
  if ('course' in rule) return sayCode(rule.course);
  const parts = ('all' in rule ? rule.all : rule.any).map((r) => sayRule(r, true));
  const text = 'all' in rule ? parts.join(' and ') : `${parts.slice(0, -1).join(', ')} or ${parts.at(-1)}`;
  return nested ? `(${text})` : text;
}
