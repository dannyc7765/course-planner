# Progress

Read this first in a new chat. Last updated 2026-12-23.

## State

Built and tested locally. **Waiting for Danny's launch approval.** Nothing is public: no GitHub repo, no deployment, no counter account, no money spent.

## Needs Danny's yes, each separately

1. Launch, after seeing the screenshots and the core prerequisite table.
2. Creating the public GitHub repo (`dannyc7765`) and pushing.
3. Deploying (planned: GitHub Pages, free).
4. The usage counter. Planned: GoatCounter's free plan. Danny creates the account, then set the repo variable `VITE_COUNT_URL` to `https://<code>.goatcounter.com/count` for the build. Until then nothing is counted.

## After approval

- Add a Pages deploy workflow that runs only after CI passes. `vite.config.ts` already uses a relative base.
- Confirm CI passes on GitHub (it has never run there), open the live site, confirm the counter gets one visit and one plan.
- Add the live link to the README.
- Give Danny: links and number table, four resume bullets, launch post, and the prep sheet in `private/` (git-ignored).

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
