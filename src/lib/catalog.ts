import data from '../data/courses.json';
import status from '../data/status.json';
import type { Rule } from './rule';

export type Season = 'Spring' | 'Summer' | 'Fall';
export interface Term { code: string; name: string; open: boolean }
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
  /** What the College Catalog says, on the day it was last read. */
  catalog: { url: string; title: string; credits: number | null; ruleId: string | null; consent: boolean; offered: Season[] } | null;
  checked: string;
}

export const courses = data.courses as unknown as Course[];
export const byCode: ReadonlyMap<string, Course> = new Map(courses.map((c) => [c.code, c]));
/** Newest first. `open` means Atlas shows it as a current schedule, not a historical one. */
export const terms: Term[] = data.terms;
export const openTerms = terms.filter((t) => t.open);
/** When the catalog and Atlas were last read successfully. */
export const { catalogChecked, atlasChecked } = status;
/** How many courses the catalog's own list showed, and when. New courses after that day may be missing here. */
export const { catalogTotal, catalogTotalDate } = status;
/** The rest of the catalog is checked one seventh a night. Keep in step with sliceOf in scripts/lib/courses.mjs. */
const slices = [status.catalog0, status.catalog1, status.catalog2, status.catalog3, status.catalog4, status.catalog5, status.catalog6];
export const catalogDate = (id: string) => slices[Number(id) % 7]!;
/** Every catalog page has been checked on or after this day. */
export const catalogSince = [...slices].sort()[0]!;

export const atlasLink = (code: string, term: Term) => `https://atlas.emory.edu/?keyword=${encodeURIComponent(code)}&srcdb=${term.code}`;

export function courseOf(code: string): Course {
  const found = byCode.get(code);
  if (!found) throw new Error(`Unknown course: ${code}`);
  return found;
}
