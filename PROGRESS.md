# Progress

Read this first in a new chat. Last updated 2026-12-23.

## State

Launched 2026-12-23 with Danny's approval.

- Site: https://dannyc7765.github.io/course-planner/
- Repo: https://github.com/dannyc7765/course-planner
- Every push to `main` runs all checks, then deploys only if they pass.
- Counting is on. One test visit and one test plan arrived in GoatCounter on 2026-12-23; leave them out of any usage number.
- The nightly workflow ran once by hand on 2026-12-23 and saved its date to `data-status`. Its scheduled run, its review issue and its data commit had not run yet at that point.
- The unlock search and the "Report a wrong prerequisite" link are merged and live (pull request 2).
- Pull request 3 adds search and filters for all 3,489 entries on the Emory College catalog's list of 2026-12-23. 50 random courses matched their live pages. Ask Danny before merging anything, because merging deploys.

## Still open

- **Catalog access.** On 2026-12-23 the catalog also asked for a browser check, 149 requests into the nightly trial on GitHub, after about 3,900 requests that day. The cause is not known. Danny paused the nightly workflow (`gh workflow disable nightly.yml`), and `scripts/lib/polite.mjs` refuses to contact either site without approval. Once Emory agrees: `gh variable set CATALOG_ACCESS --body permitted`, `gh workflow enable nightly.yml`, then run it by hand. The new version has never completed a run. For local scripts, set the same variable in the shell.
- **Atlas access.** Atlas's firewall started sending automated requests a browser check on 2026-12-23. Do not work around it (no browser-like user agent, no scripted browser). A permission request is drafted in `private/`. Once Emory agrees: `gh variable set ATLAS_ACCESS --body permitted`, run the nightly workflow by hand, and expect it to hold for review the first time.
- Until then, no Summer listings are stored, new terms are not picked up, and prerequisites are as read on 2026-12-23.
- **Courses newer than 2026-12-23.** The nightly check finds new pages through the sitemap, which dates from March 2026 and lacked 130 listed courses. To refresh, only after Emory approves: open the catalog's public course list in a browser, collect its links, save the IDs as `private/catalog/live.json` (`[["0037201"], ...]`), run `npm run catalog:download`, then `npm run catalog:build`, and update `catalogTotal` and `catalogTotalDate` in `src/data/status.json`.
- Danny checks the core prerequisite table against Atlas by eye.
- Test on a real phone and with a screen reader. The script for five students is `private/student-test.md`; run it after `all-subjects` is live.

## Nightly check (`.github/workflows/nightly.yml`), paused

It reads the CS and Math pages every night and about one seventh of the rest (page ID modulo 7). A change ID starts with its seventh, so accepting it rereads the same pages.

check, then the full CI with the new data, then deploy, then record. Held or failed runs open one issue. The last-checked date lives on the `data-status` branch, so daily dates do not fill `main`. GitHub pauses schedules in public repos after 60 days without activity.
A real prerequisite change needs both `src/data/courses.json` and the second copy of the rules in `tests/bruteforce.test.ts` updated.

## Decisions

- Atlas field `registration_restrictions` is the source for rules. The catalog shows only an internal group number, used as a cross-check that a rule exists.
- Stored terms: Fall 2024 to Spring 2027, fall and spring only. Summer placement in plans uses the catalog's "typically offered" field.
- Unclear means "check with your advisor". Never hand-edit `courses.json`; use `scripts/nightly.mjs`.
- Oxford and Z versions fill the matching degree slot, but unlock a course only if its rule names them.
- Paths avoid consent-only courses first, then unverified courses, then minimize the number of courses.
- State lives in the URL hash. The browser stores only the light or dark choice and, if used, the not-counted choice.
- Automatic electives prefer CS over Math substitutes, then courses listed in more terms.
- robots.txt: catalog allows all; the CS site and Atlas have none (404). The CS site's copyright link is itself a 404. Only facts are stored.

- Only 404 pages may be skipped, only in the first full download, and each is logged. Danny approved that on 2026-12-23. The nightly check stops at any 404.
- Outside CS and Math the site stores only whether a prerequisite exists. `knowsRule` in `src/lib/explore.ts` decides what may be said.
- GER labels are shown in the catalog's words. `scripts/lib/ger.mjs` maps them to filters, and an unknown label gets no filter.
- `scripts/catalog-missing.json` lists sitemap pages the catalog no longer lists, so the nightly check does not ask for them.
- Unlock search (`src/ui/Explore.tsx`): direct links first, one more step per press. It lists only courses with a readable rule that names the course. "Also needs" is the rest of the official rule and does not depend on the student's courses.
- Report links are built from a course code alone (`src/lib/report.ts`), so completed courses cannot end up in a public issue.

## Known limits

- CS 485 and CS 385 (topics) are one entry each, though Emory lets different topics count separately.
- Board takes 1.5 to 3.7 s (varies by run) to become usable on simulated slow 4G with a 4x slower processor. First paint is under 1 s.
- No screen-reader or real-phone session has been done, only automated checks and keyboard tests.

## Commands

`npm test`, `npm run test:mutants`, `npm run test:e2e`, `npm run build`, then `npm run stats` for every README number. `node scripts/screenshots.mjs` refreshes `docs/`. `npm run catalog:compare` checks 50 random courses against their live pages.
