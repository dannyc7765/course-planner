# Progress

Read this first in a new chat. Last updated 2026-12-23.

## State

Launched 2026-12-23 with Danny's approval.

- Site: https://dannyc7765.github.io/course-planner/
- Repo: https://github.com/dannyc7765/course-planner
- Every push to `main` runs all checks, then deploys only if they pass.

## Still open

- **Usage counting is off.** Danny creates a free GoatCounter account, then run `gh variable set VITE_COUNT_URL --body https://<code>.goatcounter.com/count` and re-run the workflow. Confirm one visit and one plan arrive.
- Danny checks the core prerequisite table against Atlas by eye.
- Test on a real phone and with a screen reader.
- Run `npm run data:check` before each registration period.

## Decisions

- Atlas field `registration_restrictions` is the source for rules. The catalog shows only an internal group number, used as a cross-check that a rule exists.
- Six terms checked: Fall 2024 to Spring 2027, fall and spring only.
- Unclear means "check with your advisor". Never hand-edit `courses.json`; run `npm run data:build`.
- Oxford and Z versions fill the matching degree slot, but unlock a course only if its rule names them.
- Paths avoid consent-only courses first, then unverified courses, then minimize the number of courses.
- State lives in the URL hash. The only stored item is the light or dark choice.
- Automatic electives prefer CS over Math substitutes, then courses listed in more terms.
- robots.txt: catalog allows all; the CS site and Atlas have none (404). The CS site's copyright link is itself a 404. Only facts are stored.

## Known limits

- CS 485 and CS 385 (topics) are one entry each, though Emory lets different topics count separately.
- Board takes about 3.6 s to become usable on simulated slow 4G with a 4x slower processor. First paint is under 1 s.
- No screen-reader or real-phone session has been done, only automated checks and keyboard tests.

## Commands

`npm test`, `npm run test:mutants`, `npm run test:e2e`, `npm run build`, then `npm run stats` for every README number. `node scripts/screenshots.mjs` refreshes `docs/`.
