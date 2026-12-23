import { courseOf } from './catalog';
import { sayCode, sayRule } from './say';

const ISSUES = 'https://github.com/dannyc7765/course-planner/issues/new';

/** What the site says about a course's prerequisites, in one sentence. */
export function sayPrerequisite(code: string): string {
  const c = courseOf(code);
  if (c.check) return `Check with your advisor. ${c.check}`;
  return c.rule ? sayRule(c.rule) : 'None listed';
}

/** What is shown for a course outside CS and Math, where only the catalog facts are known. */
export interface About { shown: string; source: string; read: string }

function aboutTracked(code: string): About {
  const c = courseOf(code);
  return { shown: sayPrerequisite(code), source: c.source ? `${c.source.name}, ${c.source.url}` : 'None. This course is only named in another course’s rule.', read: c.checked };
}

/** A prefilled GitHub issue. It takes only facts about one course, so a student's own courses can never end up in it. */
export function reportLink(code: string, about = aboutTracked(code)): string {
  const body = [
    `**Course:** ${sayCode(code)}`,
    `**Prerequisites shown on the site:** ${about.shown}`,
    `**Source:** ${about.source}`,
    `**Read on:** ${about.read}`,
    '',
    '**What Emory’s page says instead:**',
    '',
    '',
    '_This issue is public. Please leave out your name, student ID and the courses you have taken._',
  ].join('\n');
  return `${ISSUES}?${new URLSearchParams({ title: `Wrong prerequisite: ${sayCode(code)}`, body })}`;
}
