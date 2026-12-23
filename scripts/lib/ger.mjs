// The catalog abbreviates GERs in several ways ("Humanities&Arts w. CW/ETHN(*)"). This maps each label to the
// requirements it names, for the filter. The original label is what the site stores and shows for a course.
const MAIN = [
  [/^humanities ?(&|and) ?arts/i, 'Humanities and Arts'], [/^social sciences/i, 'Social Sciences'], [/^natural sciences/i, 'Natural Sciences'],
  [/^quantitative reasoning/i, 'Quantitative Reasoning'], [/^intercult(ural|\.) ?comm(unication|\.)/i, 'Intercultural Communication'],
  [/^(continuing|cont\.) ?comm\.? ?& ?writing/i, 'Continuing Communication and Writing'], [/^race and ethnicity/i, 'Race and Ethnicity'],
  [/^(experience and application|exp\. ?& ?application)/i, 'Experience and Application'], [/^first[- ]year seminar/i, 'First-Year Seminar'],
  [/^first[- ]year writing/i, 'First-Year Writing'], [/^physical education/i, 'Physical Education'],
  // Two labels outside the current list. Each is its own filter, in the catalog's words, and is not matched to a newer requirement.
  [/^history, society, cultures/i, 'History, Society, Cultures'], [/^health/i, 'Health'],
];
const ALSO = { CW: 'Continuing Communication and Writing', ETHN: 'Race and Ethnicity' };

/** An empty list means the label is not one this file knows. It is still shown, but no filter claims it. */
export function gerGroups(label) {
  if (!label) return [];
  const text = label.replace(/\(\*\)\s*$/, '').trim(), main = MAIN.find(([re]) => re.test(text));
  if (!main) return [];
  const rest = text.replace(main[0], '').trim();
  if (!rest) return [main[1]];
  const extra = /^(?:w\.|with) ?([A-Z]+(?:\/[A-Z]+)*)$/.exec(rest)?.[1].split('/');
  return extra?.every((x) => ALSO[x]) ? [...new Set([main[1], ...extra.map((x) => ALSO[x])])] : [];
}
