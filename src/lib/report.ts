import { courseOf } from './catalog';
import { sayCode, sayRule } from './say';

const ISSUES = 'https://github.com/dannyc7765/course-planner/issues/new';

/** What the site says about a course's prerequisites, in one sentence. */
export function sayPrerequisite(code: string): string {
  const c = courseOf(code);
  if (c.check) return `Check with your advisor. ${c.check}`;
  return c.rule ? sayRule(c.rule) : 'None listed';
}

/** A prefilled GitHub issue. It takes only a course code, so a student's own courses can never end up in it. */
export function reportLink(code: string): string {
  const c = courseOf(code);
  const body = [
    `**Course:** ${sayCode(code)}`,
    `**Prerequisites shown on the site:** ${sayPrerequisite(code)}`,
    `**Source:** ${c.source ? `${c.source.name}, ${c.source.url}` : 'None. This course is only named in another course’s rule.'}`,
    `**Read on:** ${c.checked}`,
    '',
    '**What Emory’s page says instead:**',
    '',
    '',
    '_This issue is public. Please leave out your name, student ID and the courses you have taken._',
  ].join('\n');
  return `${ISSUES}?${new URLSearchParams({ title: `Wrong prerequisite: ${sayCode(code)}`, body })}`;
}
