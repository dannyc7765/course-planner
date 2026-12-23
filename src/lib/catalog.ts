import data from '../data/courses.json';
import type { Rule } from './rule';

export type Kind = 'cs' | 'math' | 'oxford' | 'other';
export interface Course {
  code: string;
  title: string;
  credits: [number, number] | null;
  kind: Kind;
  /** False when the course is only named inside another course's rule. */
  listed: boolean;
  /** The official rule. `null` with no `check` means no prerequisite is listed. */
  rule: Rule | null;
  /** Why this course must be checked with an advisor, or null when its rule is readable. */
  check: string | null;
  /** Department consent is required to enroll. */
  consent: boolean;
  /** Atlas terms, of those checked, in which the course was listed. */
  terms: string[];
  source: { name: string; url: string } | null;
  catalog: string | null;
  checked: string;
}

export const courses = data.courses as unknown as Course[];
export const byCode: ReadonlyMap<string, Course> = new Map(courses.map((c) => [c.code, c]));
export const checkedOn = data.checked;
export const termsChecked = data.termsChecked;

export function courseOf(code: string): Course {
  const found = byCode.get(code);
  if (!found) throw new Error(`Unknown course: ${code}`);
  return found;
}
