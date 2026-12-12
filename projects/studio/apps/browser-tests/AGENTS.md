# @microeinhundert/studio-browser-tests: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md) and the Studio's [`AGENTS.md`](../../AGENTS.md). What the CLI does for its user is in the [`README.md`](README.md); this file holds what a contributor cannot read off the code.

## Code rules

The package follows [`docs/conventions.md`](../../../../docs/conventions.md), with these differences:

- `src/` is local tooling like the Site's `scripts/`: the CLI entry runs its own effects, and failures cross no wire.
- Specs (the `specs/` folders below `src/features/*/api/` and `src/shared/api/`) use Playwright's Promise-based API with `async` functions. They are Playwright tests, one test per file except the capture specs, and import `recordedTest` from `src/features/authoring/api/specs/recorded-test.ts` (`rest()` holds a state on screen so the recording is readable, `callTool` calls one MCP tool as the signed-in user).
- A spec reads a value out of the page through `page.exposeFunction`: the lint bans `window`, `Reflect.get` and type assertions. `recordFocusAtClose` in `src/shared/api/specs/library-grid.ts` is the pattern.
- A spec asserts that a kit dialog is open or closed on something inside it, its heading, never on the dialog: Playwright's `toBeVisible()` reports a kit `<dialog popover="manual">` hidden, because the element has no box. `filtersTitle` in `src/shared/api/specs/snapshot-filters.ts` is the pattern.
- `npx playwright test --list` works from this folder with no Site and no variable set, as a cheap check that the specs' imports resolve; `playwright.config.ts` then defaults `BROWSER_TESTS_SITE_ORIGIN` and `BROWSER_TESTS_SPEC_OUTPUT`.

## Running Sites

- Every Site that `run`, `capture`, `verify`, `e2e` and this package's tests start gets an empty state folder (`freshSiteState`, `STUDIO_STATE_FOLDER`) and an empty Vite dependency cache (`freshSiteCache`, `BROWSER_TESTS_CACHE_FOLDER`) in the system's temporary folder, removed when it stops. Vite takes no lock on its cache and a dev server that re-optimizes replaces files another one still loads, and two Sites on one D1 state corrupt each other. Warm and cold starts differ less than the variance of a start, so no run copies a cache. `serve` alone shares `projects/studio/apps/site/.wrangler/state` with `npm run dev` and `node_modules/.vite-browser-tests`; do not run it beside `npm run dev`.
- A killed run (SIGKILL, the out-of-memory killer) cannot stop its dev servers. `recordDevServer` writes `.dev-servers/<port>-<run>.json` (git-ignored) and every dev server start reaps the entries of runs that are gone (`reapLeftoverDevServers`): it kills a recorded group only when a member still runs this package's `site-overlay.config.ts` or every member is a `workerd` under this repository's `node_modules`, so a reused process id is left alone. `sweepStale` does the same for `generated-specs/run-<pid>-<random>/`, the per-run folder of the specs Claude writes.
- `e2e` costs minutes because each flow gets a Site of its own: the dev server's first answer takes about 20 s and seeding the largest library about 35 s. Pointing a flow at a running Site would save only the dev server and give up the clean state the flows rely on.

## Seeding

- A builder (`src/features/scenarios/lib/`, dispatched by `scenario-builders.ts`) writes state through the app itself, by the Site's own test helpers (`seededStudio`), so a builder breaks when the app's tools change. The helpers import the Site's aliases and assets, which only the Site's toolchain resolves: `seedSite` runs the Site's `vp test` with `seed.vitest.config.ts` and `seed-runner.ts` as its only test file.
- A child that loads another package's vite config unsets `HOUSE_COVERAGE` (`seedEnvironment`): this package's `npm run test:coverage` sets it, and an inheriting child would hold the Site's `src/` to the Site's thresholds and fail.
- A builder that needs a BFL behaviour selects it first (`selectBflBehaviour`, over `PUT /control/bfl-behaviour`); a job keeps the behaviour it was submitted under.
- A case whose state no builder covers seeds the rest inside its spec and sets `usesOneOffBuilder`.

## Keeping the Worker off the internet

`@cloudflare/vite-plugin` has no outbound hook (issue #11), so `site-overlay.config.ts` is the Site's `vite.config.ts` plus one plugin that prepends an import to the Worker entry; the import replaces the Worker's global `fetch` with `redirectedFetch` before the application loads. The Site's source and scripts stay untouched, so the BFL client and its URL guard run as they ship. `bfl.ai` goes to the stand-in unchanged, `oaiusercontent.com` to `/chat-files`, `commons.wikimedia.org` to `/commons`, `api.openverse.org` to `/openverse`; any other host is refused. The photographs of the Snapshot Finder are requested by the browser, so `routeSnapshotImages` answers them in the specs that need them; routing every spec makes Playwright intercept each request and slows the other states past their timeout. The fake Commons answers in the shape of `projects/studio/packages/image-search/tests/features/commons/fixtures/`, with dates inside the capture window of the fixed clock.

## Browser builds

- Playwright finds the video recorder's ffmpeg only as `$PLAYWRIGHT_BROWSERS_PATH/ffmpeg-<pinned revision>`. `ffmpegBrowsersFolder` runs first in every command, fails at once when no ffmpeg executable exists, and synthesizes `node_modules/.cache/browser-tests/browsers` (`BROWSER_TESTS_BROWSERS_FOLDER` names another) holding links to the real folder plus the newest shipped ffmpeg under the wanted name. It removes nothing but links; a file of its own in that folder stops the run, naming it.
- A cloud session that cannot download ships older builds in `/opt/pw-browsers`. `playwright.config.ts` launches what `installedChromium` of `@microeinhundert/test-kit` chooses; point the commands at the image's folder with `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers`. A script of your own that calls a stock `chromium.launch()` fails there: pass `executablePath` or take the options of `installedChromium(chromium.executablePath())`. Such a run stands in for the cloud session; the `browser` job of `.github/workflows/studio.yml` is the reference.

## Capture and verify

- A reference screenshot is committed with `<page>.<width>.txt`, whose first line is `sha256:<seal>` over the screenshot's bytes and the text (`screenshot-record.ts`). `capture` keeps a file whose screenshot still matches within the tolerance and whose text is unchanged (`keepUnchanged`), because a full-page screenshot draws the antialiased edges of fixed layers in one of two variants at random and would rewrite files on every capture. An edited record or a replaced screenshot has no valid seal: `capture` takes it again and `verify` reports it.
- A full-page screenshot draws a fixed element once over the first viewport. `withFixedAtPageEnd` pins fixed elements shorter than half the viewport and centred in its lower half (the dock) to the page end around each screenshot and `verify`'s comparison; axe runs with the dock fixed.
- The capture and verify specs run while the dev server may rebuild the Site; `requireNoRebuild` fails both commands when two pages loaded different `?v=` hashes of `hydrate.js`, and `capture` stages into `.staging-*` so a failed capture leaves the references as they were.
- The baselines were captured where every system font of the Site resolves to Inter (`fonts-inter` and `assets/fontconfig/56-prefer-inter.conf`). A stock `ubuntu-latest` falls back to DejaVu or Liberation Sans and moves every screenshot (#846), so the `browser` job installs both before `verify`. The Chromium build does not matter within the tolerance.

## Planning and reporting

- The answer of `plan` is structured output of `CandidatePlanSchema`. Claude answers "nothing to test" as `{"nothingToTest":"…"}` and a plan as `{"cases":[…]}`, each under its own key: structured output fixes the keys of each branch in order, and a shared `kind` let the first key commit it to the wrong branch.
- A pull request's `## Test plan` items are binding: a plan that leaves one out is rejected. The cap (`requireSelectedCases`) is applied in code, not by Claude.
- Claude's tools are read-only, confined to the checkout and a scratch folder (`readableRoot`), and `read_file` refuses git-ignored files such as `.env`. The dev server, the seeding and Playwright run without `WITHHELD_SECRETS` (`ANTHROPIC_API_KEY`, `GH_TOKEN`, `GITHUB_TOKEN`), so a spec steered by a pull request cannot read them.
- The report comment is sticky: `upsertComment` replaces the first comment of the reporting account that starts with `REPORT_MARKER`. Recordings upload through `gh api` to `https://uploads.github.com/user-attachments/assets`, which refuses the workflow's own token (issue #10).
- `.github/workflows/studio-browser-tests.yml` splits the work: the `test` job checks out the pull request with a read-only token and `ANTHROPIC_API_KEY`; the `report` job checks out the default branch with `BROWSER_TESTS_TOKEN` and runs no code of the pull request, only reading the results through the manifest's schema.
