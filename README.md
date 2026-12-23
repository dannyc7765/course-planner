# Switchboard

An unofficial course planner for Emory computer science students. Mark the courses you have finished, and the board lights up what you can take next.

Not run or endorsed by Emory University. Always confirm a plan with your advisor and Degree Tracker.

![The prerequisite board with four completed courses](docs/board-light.png)

**Use it:** https://dannyc7765.github.io/course-planner/

## What it does

- Shows what you can take next, what is locked, and exactly what each locked course is missing.
- Finds the shortest prerequisite path to any CS course or listed Math course.
- Drafts a CS BA or BS semester plan you can rearrange, and warns when a move breaks a prerequisite.
- Shares through a link and prints cleanly. No account. Your courses stay in the part of the address that browsers never send to a server.

## Where the data comes from

Rules come from Emory's public [Course Atlas](https://atlas.emory.edu/), course records from the [Emory College Catalog](https://college.catalog.emory.edu/), and degree requirements from the CS department's [BA](https://computerscience.emory.edu/undergraduate/degrees-and-requirements/cs-ba.html) and [BS](https://computerscience.emory.edu/undergraduate/degrees-and-requirements/cs-bs.html) pages. Every record keeps its source link and the date it was checked. Course descriptions are not copied.

The [CS department FAQ](https://computerscience.emory.edu/undergraduate/faqs.html) confirms two rules the planner depends on: a prerequisite cannot be taken at the same time as the course that needs it, and an S grade satisfies a prerequisite.

If a rule is missing, unclear, topic-based, needs department consent, or belongs to another department, the course says "check with your advisor". Atlas's rule for MATH 250, for example, mixes "and" with "or" without brackets, so the site does not interpret it.

## How it works

- `src/lib/rule.ts` turns an official sentence into an AND/OR tree, and refuses anything ambiguous.
- `src/lib/planner.ts` holds all planning logic as pure functions, with no interface code.
- `src/ui/` is the React interface. The map is laid out from the rules themselves, not by hand.
- `scripts/build-data.mjs` rebuilds the data from the live sources.

An Oxford College course opens another course only when the official rule names it. Atlas lists `CS_OX 253` for CS 315 but not for CS 377, so with only `CS_OX 253` completed, CS 377 says to check with an advisor.

## How it was checked

A separate checker, with every rule written out a second time from the Atlas text instead of read by the parser, answers the same questions by trying possibilities one by one. The planner is compared with it on random course histories.

| Measure | Result | Command |
| --- | --- | --- |
| Course records | 90, including all 46 CS courses in the catalog | `npm run stats` |
| Records with a readable official rule | 59 | `npm run stats` |
| Records marked "check with your advisor" | 31 | `npm run stats` |
| Records matching the live sources on 2026-12-23 | 90 of 90 | `npm run data:check` |
| Random course histories compared | 12,000, with 0 disagreements | `npm run test:brute` |
| Course states compared in those histories | 1,080,000 | `npm run test:brute` |
| Planted bugs caught | 12 of 12 | `npm run test:mutants` |
| Browser and accessibility tests | 37 passed, 1 skipped (mouse dragging, on the phone profile) | `npm run test:e2e` |
| JavaScript size, gzipped | 80.3 kB | `npm run stats` |
| First paint, development computer | 140 ms | `npm run stats` |
| First paint, simulated slow 4G and 4x slower processor | 796 ms | `npm run stats` |
| Board usable, same slow simulation | 3,567 ms | `npm run stats` |

Timings are medians of 7 loads on one computer and vary between runs.

The first planted-bug run caught 11 of 12. The miss showed that a step in the degree matching could never change a result. That step was removed, the simpler version was checked against every possible assignment, and a different degree bug took its place.

The accessibility tests use axe on three page states, in light and dark mode, at desktop and phone sizes. Automated scans find only some accessibility problems.

## Limits

- It covers CS and Math requirements only, not general education, total credit hours or grades.
- "Listed in Atlas" is a record of past and current terms, never a promise that a course will be offered.
- Rules can change. `npm run data:check` reports any difference from the live sources.

## Run it

Needs Node 24.

```sh
npm install
npm run dev
npm run test
npx playwright install chromium
npm run test:e2e
```

Set `VITE_COUNT_URL` when building to count page visits and plans created. It sends only those two event names: no cookies, no course data, no referrer. Without it, nothing is counted.

Built with Claude Code under my direction.
