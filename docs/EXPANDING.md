# Beyond CS: plan and estimate

Nothing outside CS, Math and the few courses their rules name has been downloaded. These are estimates.

## How many courses

- The Emory College catalog lists **3,489 courses** (its own search total on 2026-12-23).
- That excludes Oxford College, Business and Nursing. Their totals have not been counted, so "all of undergraduate Emory" is larger.
- Atlas's subject menu has 259 subjects, 59 of them Oxford. That menu includes graduate and professional schools.

## How many requests

| Part | Basis | First run | Later runs |
| --- | --- | --- | --- |
| Catalog pages | 1 per course, plus robots.txt | 3,490 | 3,490 |
| Atlas searches | 259 subjects at most, times 8 terms at first (6 regular, 2 summer) and 2 open terms later | 2,072 | 518 |
| Atlas course details | 1 per listed course. In CS, 37 of 46 catalog courses were listed, about 80% | 2,806 | 2,806 |
| **Total** | | **about 8,400** | **about 6,800** |

At the measured pace of about 3 seconds a request (101 requests took 5.0 minutes), that is about 7 hours for the first run and 5.7 hours after. A GitHub job may run for at most 6 hours.

So a nightly full update is the wrong design. In order of preference:

1. Ask Emory for one export of course numbers, titles, credits and requirement rules. That replaces thousands of requests with one file.
2. If they allow requests instead, check one seventh of the subjects each night (about 1,000 requests, under an hour), and open terms for popular subjects nightly.

**Atlas must say yes first.** On 2026-12-23 it began answering automated requests with a browser check. The planner does not work around that.

## What the site should become

One map of 3,489 courses would be unreadable. Most courses have few links, and most students care about one course at a time. The CS site already follows this order, using only current data. The order on the page should be:

1. **Search.** One box, for a course number or title in any subject.
2. **What does this unlock?** For the chosen course: what it needs on the left, the course in the middle, what it opens on the right. Show direct links first, and open further steps on request.
3. **What can I take next?** The current list, filtered by subject and semester.
4. **A subject map.** The current board, one subject at a time, only where rules form real chains. CS keeps its board. A subject with few prerequisites gets a list.

Links between subjects matter most here, such as MATH 221 opening CS 334. The neighborhood view shows them. A map of one subject shows outside courses only at its edge.

## Data size

Records take about 46 bytes each when compressed, so all 3,489 would be about 160 kB. That is too much to load before the first paint. Plan: a small search index (number, title, subject) first, then one file per subject when needed, plus a prebuilt "unlocks" index so the reverse lookup never needs every file.

## Already prepared

- The rule reader accepts any subject code, and still reads all 59 current rules exactly as before.
- Subjects live in `scripts/subjects.json`. Adding one needs no code change in the Atlas reader.
- The publish gate, slow request client and term discovery do not depend on subject.

## Still needed for each subject

- Catalog page numbers. The catalog's list loads in the browser, so they are matched by hand today.
- A second, separately written copy of its rules for the brute-force checker, or a sample of them. Writing out 3,489 is not realistic, so large subjects need a random sample checked by a person.
- Degree requirements. These are prose on each department's page, so the semester planner stays CS-only until someone encodes and reviews each major.
- A review step for unclear rules. In the current data, 22 of 81 listed courses need an advisor check.
