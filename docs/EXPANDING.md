# Beyond CS: what is done and what is left

Search, filters and catalog facts now cover every subject in the Emory College catalog (see the README for counts and how they were checked). Prerequisite rules are still read only for CS and Math. This page is about the rest.

## Adding prerequisite rules for other subjects

The catalog says only that a rule exists. The rule itself is in Atlas. These are estimates, not measurements:

| Part | Basis | First run | Later runs |
| --- | --- | --- | --- |
| Atlas searches | 259 subjects at most (59 of them Oxford), times 8 terms at first and 2 open terms later | 2,072 | 518 |
| Atlas course details | 1 per listed course. In CS, 37 of 46 catalog courses were listed, about 80% of 3,489 | 2,806 | 2,806 |

The best way is still to ask Emory for one export of course numbers and requirement rules. That replaces thousands of requests with one file.

**Emory must say yes first.** On 2026-12-23 both Atlas and the catalog began answering automated requests with a browser check. The planner does not work around that.

## What the site would gain

- "Unlocks" and "can take next" for every subject. Links between subjects matter most, such as MATH 221 opening CS 334.
- A board for a subject only where its rules form real chains. A subject with few prerequisites is better as a list.
- A prebuilt "unlocks" index, so the reverse lookup never needs every subject file.

## Already prepared

- The rule reader accepts any subject code, and still reads all 59 current rules exactly as before.
- Subjects live in `scripts/subjects.json`. Adding one needs no code change in the Atlas reader.
- The publish gate, slow request client and term discovery do not depend on subject.

## Still needed

- Newer courses. The catalog's sitemap is out of date, and its live course list loads only in a browser. The nightly check cannot see a new course until the sitemap has it.
- Oxford College, Business and Nursing. They are not in the Emory College catalog and have not been counted.

For each subject:

- A second, separately written copy of its rules for the brute-force checker, or a sample of them. Writing out 3,489 is not realistic, so large subjects need a random sample checked by a person.
- Degree requirements. These are prose on each department's page, so the semester planner stays CS-only until someone encodes and reviews each major.
- A review step for unclear rules. In the current data, 22 of 81 listed courses need an advisor check.
