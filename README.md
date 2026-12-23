# Switchboard

An unofficial course finder for Emory College, with a planner for computer science students. Search every subject by number or title. In the CS planner, mark the courses you have finished and the board lights up what you can take next.

Not run or endorsed by Emory University. Always confirm a plan with your advisor and Degree Tracker.

![Searching all subjects](docs/search.png)

![The CS prerequisite board with four completed courses](docs/board-light.png)

**Use it:** https://dannyc7765.github.io/course-planner/

## What it does

Across all Emory College subjects:

- Finds any course by number or title, with filters for subject, GER, credits and usual semester.
- Shows its credits, GER, usual semesters, whether it needs consent, and a link to its catalog page.
- Outside CS and Math, says only whether a prerequisite exists, with a link to Atlas. It never guesses the rule and never shows those courses as ready to take.

For CS and the Math that CS students take:

- Answers "What does this unlock?": what a course needs, what it opens, and what else each opened course needs. Further steps appear on request.
- Shows what you can take next, what is locked, and exactly what each locked course is missing.
- Shows "Listed for Spring 2027" only when Atlas lists the course for that semester, with a link to Atlas for sections and seats.
- Finds the shortest prerequisite path to any CS course or listed Math course.
- Drafts a CS BA or BS semester plan you can rearrange, with or without summers, and warns when a move breaks a prerequisite.
- Has a "Report a wrong prerequisite" link that fills in a GitHub issue with the course, the rule shown and its source, and never the student's own courses.
- Shares through a link and prints cleanly. No account. Your courses stay in the part of the address that browsers never send to a server.

## Where the data comes from

**All subjects.** Facts come from each course's page in the [Emory College Catalog](https://college.catalog.emory.edu/): code, title, department name, credits, GER, usual semesters, consent, whether a prerequisite exists, and the page link. On 2026-12-23 the catalog's own list had 3,489 entries, and all of them are here, in 67 subjects. A few are placeholders rather than classes, such as `EAS 999XFR` and `GENEDRQT IECS`. They are kept because the catalog lists them.

The catalog's sitemap, last updated in March 2026, did not match that list. It named 483 pages the list no longer has and lacked 130 newer ones. The newer pages were found through the links in the catalog's public course list, never by guessing addresses. The nightly check still finds new courses through the sitemap, so **courses added after 2026-12-23 may be missing** until Emory updates it.

**CS and Math.** Rules come from Emory's public [Course Atlas](https://atlas.emory.edu/), course records from the [Emory College Catalog](https://college.catalog.emory.edu/), and degree requirements from the CS department's [BA](https://computerscience.emory.edu/undergraduate/degrees-and-requirements/cs-ba.html) and [BS](https://computerscience.emory.edu/undergraduate/degrees-and-requirements/cs-bs.html) pages. Every record keeps its source link and the date it was checked. Course descriptions are not copied.

The [CS department FAQ](https://computerscience.emory.edu/undergraduate/faqs.html) confirms two rules the planner depends on: a prerequisite cannot be taken at the same time as the course that needs it, and an S grade satisfies a prerequisite.

If a rule is missing, unclear, topic-based, needs department consent, or belongs to another department, the course says "check with your advisor". Atlas's rule for MATH 250, for example, mixes "and" with "or" without brackets, so the site does not interpret it.

## How it works

- `src/lib/rule.ts` turns an official sentence into an AND/OR tree, and refuses anything ambiguous.
- `src/lib/planner.ts` holds all planning logic as pure functions, with no interface code.
- `src/lib/explore.ts` is the search across subjects. A small index loads after the first paint, and one file per subject loads when a course is opened.
- `src/ui/` is the React interface. The map is laid out from the rules themselves, not by hand.
- `scripts/nightly.mjs` checks the data and decides whether changes may be published.

An Oxford College course opens another course only when the official rule names it. Atlas lists `CS_OX 253` for CS 315 but not for CS 377, so with only `CS_OX 253` completed, CS 377 says to check with an advisor.

## Keeping the data current

Every night a GitHub Action reads the catalog pages for the CS and Math courses in the planner, plus about one seventh of the rest, so every page is checked about once a week. It makes one request at a time, two seconds apart, under an honest name that links to this repository. It stops at the first error and never retries.

New data is published only if every test passes. If a prerequisite or consent flag changes, a course is added or renumbered, or more than 5% of the records read that night change, the site keeps the old data and an issue is opened for review.

**Course Atlas is not part of the nightly check yet.** On 2026-12-23 it began answering automated requests with a browser check, and this project does not work around that. Prerequisites and term listings are therefore as read on that date, and the site says so. The nightly check still notices when the catalog gives a course a different prerequisite rule number, but not a rewording under the same number. The Atlas reader, including automatic discovery of new Spring, Summer and Fall terms, is finished and tested against a stand-in server. It stays off until Emory permits it.

What it would take to add prerequisite rules for other subjects is in [docs/EXPANDING.md](docs/EXPANDING.md).

## How it was checked

**All subjects.** 50 randomly chosen courses, in 30 subjects, were compared with their live catalog pages, field by field. The pages were read a second way, by a browser engine and separately written code. All 350 fields matched. The first attempt reported 50 mismatches, all in credits. The fault was in the comparison's own reader, which could not find the credits on any page. It was fixed and the same 50 courses were read again. The sample can miss rare errors.

**CS and Math.** A separate checker, with every rule written out a second time from the Atlas text instead of read by the parser, answers the same questions by trying possibilities one by one. The planner is compared with it on random course histories.

| Measure | Result | Command |
| --- | --- | --- |
| Catalog entries | 3,489 in 67 subjects | `npm run stats` |
| Entries with a prerequisite | 732 | `npm run stats` |
| Entries whose page gives no usual semester | 1,389 | `npm run stats` |
| Random courses compared with their live pages on 2026-12-23 | 50, with 0 of 350 fields different | `npm run catalog:compare` |
| CS and Math records in the planner | 90, including all 46 CS courses in the catalog | `npm run stats` |
| Planner records with a readable official rule | 59 | `npm run stats` |
| Planner records marked "check with your advisor" | 31 | `npm run stats` |
| Random course histories compared | 12,000, with 0 disagreements | `npm run test:brute` |
| Course states compared in those histories | 1,080,000 | `npm run test:brute` |
| Planted bugs caught | 18 of 18 | `npm run test:mutants` |
| Browser and accessibility tests | 71 passed, 1 skipped (mouse dragging, on the phone profile) | `npm run test:e2e` |
| JavaScript size, gzipped | 88.1 kB | `npm run stats` |
| Search index, gzipped, loaded after the first paint | 36.7 kB | `npm run stats` |
| Largest subject file, gzipped | 4.2 kB | `npm run stats` |
| First paint, development computer | 72 ms | `npm run stats` |
| First paint, simulated slow 4G and 4x slower processor | 516 ms | `npm run stats` |
| CS board usable, same slow simulation | 1,733 ms | `npm run stats` |
| Search ready, same slow simulation | 1,953 ms | `npm run stats` |

Timings are medians of 7 loads on one computer and vary between runs.

The first planted-bug run caught 11 of 12. The miss showed that a step in the degree matching could never change a result. That step was removed, the simpler version was checked against every possible assignment, and a different degree bug took its place. Later, a new bug that repeated courses in the unlock search was missed because the test tried only one course. The test now checks every course in both directions.

The accessibility tests use axe on six page states, in light and dark mode, at desktop and phone sizes. Automated scans find only some accessibility problems.

## Limits

- Prerequisite rules, "can take next" and semester plans cover CS and Math only. GER is shown for each course, but plans do not track GER, total credit hours or grades.
- It covers Emory College only, not Oxford College, Business or Nursing, apart from the Oxford courses that CS and Math rules name.
- "Usual semester" is the catalog's own wording, not a promise. Many pages give none.
- "Listed in Atlas" is a record of past and current terms, never a promise that a course will be offered.
- Rules can change. `npm run data:check` compares one night's share of the data with the live catalog, and `npm run catalog:compare` does it for random courses.

## Run it

Needs Node 24.

```sh
npm install
npm run dev
npm run test
npx playwright install chromium
npm run test:e2e
```

Open the site once with `?count=off` to keep your own browser out of the visit count, or `?count=on` to undo that.

Set `VITE_COUNT_URL` when building to count page visits and plans created. It sends only those two event names: no cookies, no course data, no referrer. Without it, nothing is counted.

Built with Claude Code under my direction.
