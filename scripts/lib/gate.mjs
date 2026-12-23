import { createHash } from 'node:crypto';
import { sayRule } from '../../src/lib/say.ts';

const LIMIT = 0.05;
// The date a record was read is not a change to the record.
const bare = ({ checked: _checked, ...rest }) => rest;
const flat = (v) => JSON.stringify(v ?? null);
const prerequisite = (c) => flat([c.rule, c.check, c.consent, c.catalog?.ruleId ?? null, c.catalog?.consent ?? null]);
const say = (c) => (!c ? 'no record' : `${c.check ? `check with advisor (${c.check})` : c.rule ? sayRule(c.rule) : 'none listed'}; catalog rule ${c.catalog?.ruleId ?? 'none'}${c.consent || c.catalog?.consent ? '; consent required' : ''}`);

/** Decide whether new data may be published without a person looking at it. */
export function compareData(before, after) {
  const a = new Map(before.courses.map((c) => [c.code, c])), b = new Map(after.courses.map((c) => [c.code, c]));
  const codes = [...new Set([...a.keys(), ...b.keys()])];
  const changed = codes.filter((k) => !a.has(k) || !b.has(k) || flat(bare(a.get(k))) !== flat(bare(b.get(k))));
  const rules = changed.filter((k) => !a.has(k) || !b.has(k) || prerequisite(a.get(k)) !== prerequisite(b.get(k)));
  const share = changed.length / a.size;
  const reasons = [];
  if (rules.length) reasons.push(`Prerequisites changed, or a course was added or removed: ${rules.length}.`);
  if (share > LIMIT) reasons.push(`${changed.length} of ${a.size} records changed (${(share * 100).toFixed(1)}%), over the ${LIMIT * 100}% limit.`);
  const fingerprint = createHash('sha256').update(flat(after.courses.map(bare))).digest('hex').slice(0, 12);
  const lines = changed.map((k) => {
    const x = a.get(k), y = b.get(k);
    if (rules.includes(k)) return `- **${k}** prerequisite\n  - before: \`${say(x)}\`\n  - after: \`${say(y)}\`\n  - source: ${(y ?? x).source?.url ?? 'none'} and ${(y ?? x).catalog?.url ?? 'no catalog page'}`;
    const fields = Object.keys(y).filter((f) => f !== 'checked' && flat(x[f]) !== flat(y[f]));
    return `- **${k}** ${fields.map((f) => `${f}: \`${flat(x[f])}\` to \`${flat(y[f])}\``).join('; ')}`;
  });
  return { decision: reasons.length ? 'hold' : 'publish', changed, rules, share, reasons, fingerprint, details: lines.join('\n') };
}
