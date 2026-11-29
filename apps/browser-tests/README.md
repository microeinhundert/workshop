# @studio/browser-tests

A CLI that tests the Studio Site in a browser: it runs the Site's dev server with the mock sign-in and a stand-in that answers every outbound request of the Worker, so no call reaches BFL and no credits are spent, seeds the state a test case needs, runs the case in a recorded browser and writes the results. It is development tooling: nothing here is a dependency of `apps/site/` or part of what the Site publishes.

## Usage

The CLI runs TypeScript directly on Node.js 26 (see `.node-version` in the repository root). It is a package of the repository's npm workspace and depends on the Site package, whose own `vp dev` it starts; `npm ci` in the repository root installs both. It spawns `vp` and `playwright` by name from the `PATH` npm gives its scripts, so run it through `npm run browser-tests`. `--pr` also needs `gh` and `git` on the system `PATH`.

```sh
npm ci --prefix ../..
npx playwright install --only-shell chromium   # once, for `run`
npm run browser-tests -- serve                 # the Site on http://localhost:5173
npm run browser-tests -- serve --port 5199 --bfl-behaviour failed
npm run browser-tests -- serve --scenario '[{"builder":"completed-generations","count":2}]'
npm run browser-tests -- run                   # the hand-written fixed case, into ./results
npm run browser-tests -- run --results out --port 5199
npm run browser-tests -- run --pr 42           # Claude's cases for a pull request; needs ANTHROPIC_API_KEY and gh
npm run browser-tests -- run --pr 42 --max-cases 3 --time-limit 15 --model claude-opus-5-5
npm run browser-tests -- plan --pr 42            # needs ANTHROPIC_API_KEY and a gh login or GH_TOKEN
npm run browser-tests -- report --out report.md  # render ./results (--results <folder>) to a file, no GitHub calls
npm run browser-tests -- report --pr 42 --artifact-url https://github.com/…/artifacts/1
npm run browser-tests -- plan --pr 42 --max-cases 3 --model claude-opus-5-5
npm run browser-tests -- capture               # screenshots and performance budget into ../site/tests/visual
npm run browser-tests -- capture --out /tmp/visual --port 5199
npm run browser-tests -- verify                # screenshots, axe and the budget against ../site/tests/visual
npm run browser-tests -- verify --baseline /tmp/visual --timings
npm run browser-tests -- e2e                   # the critical flows, each on a Site of its own
npm run check                                  # turbo: format check, house lint rules, type check, tests
```

| Command   | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `serve`   | Starts the stand-in and the Site's dev server and prints the sign-in URL. Any key of at least 8 characters connects, except the designated invalid one; generations go as `--bfl-behaviour` says (`success` by default). `--scenario` seeds the app with builders of the catalogue (below), after emptying the local storage. `Ctrl+C` stops both, with workerd.                                                                                                                                                                                                                                                                              |
| `run`     | Runs test cases and writes the results folder: with `--pr`, the cases Claude plans for that pull request, each with a spec Claude writes; without, the hand-written fixed case. A case that fails or stays inconclusive is a result and the command still succeeds; it fails, with the tool's output, only when the run could not be carried out (the Site did not start, the seeding or the browser broke, Claude gave no usable plan). With `--pr` the checkout must be the pull request's code (its head, or GitHub's merge commit of it); `--results` empties only a folder that is empty or that a run wrote (it holds `manifest.json`). |
| `plan`    | Prints the test cases Claude would run for a pull request, as JSON validated by `PlanSchema`, and runs nothing.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `capture` | Captures every page and state of the Site in the capture states (below) at every capture width, as the visual reference, and writes the performance budget the capture measured. `--out` picks the folder (the Site's `tests/visual` by default); its `baseline/` is replaced. A failing capture spec fails the command.                                                                                                                                                                                                                                                                                                                      |
| `verify`  | Captures every state the way `capture` does, but compares every page and state at every width with its screenshot in the capture folder (`--baseline`, the Site's `tests/visual` by default), runs axe on it for WCAG 2.2 AA and holds the bundle and the layout shifts to `performance-budget.json`; `--timings` also holds LCP, TTFB and INP to it, which only a quiet machine measures comparably. It prints what it measured beside the budget, writes nothing into the capture folder and fails with every difference, violation and excess.                                                                                             |
| `e2e`     | Walks the critical flows (`E2E_FLOWS` in `src/features/e2e/model/e2e-flows.ts`, specs in `src/features/e2e/api/specs/`), each on a Site of its own seeded with its scenario: connecting a rejected and an accepted key and removing it, favoriting and deleting an image in the viewer, and repeating a result into a group that completes. It fails with every flow that did not pass.                                                                                                                                                                                                                                                       |
| `report`  | Turns a results folder into the report. With `--pr` it becomes the pull request's one browser-tests comment, replacing the one of an earlier run; with `--out` it is written to a file and GitHub is not contacted.                                                                                                                                                                                                                                                                                                                                                                                                                           |

The dev server keeps its R2 and D1 state in `apps/site/.wrangler/state`, the same directory `npm run dev` of the Site uses. `run` empties that directory before every spec run, repairs included; `serve` empties it only when `--scenario` is given.

## How a case runs

A case is a `PlannedCase` (`src/features/plan/model/plan.ts`): a user story, the scenario that seeds its state, the fake BFL's behaviour and the steps with their expected outcomes. Without `--pr`, the plan is the hand-written `FIXED_CASE` with its spec `FIXED_SPEC` (`src/features/authoring/model/fixed-case.ts`); with `--pr`, it is Claude's plan (below) and Claude authors every spec.

`--time-limit` (20 minutes by default) sets the run's deadline when the command starts, and planning and the cases share it: a planning that does not finish in time fails the command, and `runCases` (`src/features/run/lib/plan-run.ts`) runs the cases one after another until they are done or the deadline is reached; a case the deadline interrupts or keeps from starting is listed as not tested. A "nothing to test" plan starts no Site and no browser.

Each case is settled by `settleCase` (`src/features/run/lib/case-settlement.ts`) between its author (`CaseAuthor`, `src/features/authoring/model/case-author.ts`) and the browser:

1. The author provides the first spec.
2. The spec runs on a Site of its own (`onFreshSite` in `src/features/run/lib/fresh-site.ts`, called by `runOnFreshSite` in `src/features/run/lib/case-run.ts`): the Site's local storage is emptied (`src/features/site/api/site-state.ts`), the dev server starts against the stand-in, the scenario is seeded (`src/features/seeding/api/seed-site.ts`), the case's BFL behaviour is selected, and Playwright runs the spec (`src/features/browser/api/spec-run.ts`) in one signed-in Chromium at 1280×720, recorded from its first frame. The dev server stops when the spec ends.
3. A passing run settles the case as `passed`. A failed run goes to the author, who judges whether the app or the spec is at fault. The app's fault settles the case as `failed`, with the author's explanation. A faulty spec is repaired and step 2 repeats, at most `MAX_REPAIRS` (2) times; a spec that still fails then settles the case as `inconclusive`. An author that cannot write or judge a spec (Claude does not answer, or a spec cannot be saved) settles the case as `inconclusive` with the reason, and the run goes on; only a Site, seeding or browser that cannot run fails the command. Requests to the Anthropic API retry timeouts, rate limits, server errors, overload and lost connections (`src/features/claude/api/claude.ts`) up to 4 times in all, with exponential back-off, before a task fails.
4. The recording of the last run is encoded as H.264 MP4 into the results folder (`src/features/report/api/mp4-encoding.ts`), stepping the quality down until the file is within 10 MB, and the screenshot of a failure is copied.

| Author                                                         | First spec                             | Judging a failure                                                                                                             |
| -------------------------------------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `fixedAuthor` (`src/features/authoring/lib/fixed-author.ts`)   | the hand-written spec                  | always the app's fault, in Playwright's words                                                                                 |
| `claudeAuthor` (`src/features/authoring/lib/claude-author.ts`) | Claude writes it from the planned case | Claude reads the spec, Playwright's failure and the screenshot, checks the app's code, and blames the app or repairs the spec |

Claude writes specs under `AUTHORING_INSTRUCTIONS` (`src/features/authoring/model/authoring-instructions.ts`) and returns their source as structured output; the CLI saves each attempt as `generated-specs/<case>.<attempt>.spec.ts`. That folder (`src/features/authoring/api/spec-workspace.ts`) is also Claude's scratch folder and holds Playwright's output; Git ignores it and the run removes it when it ends, whatever the outcome, so no generated spec stays in the working tree.

### Seeding

A scenario (`ScenarioSchema` in `src/features/scenarios/model/scenario.ts`) is a list of catalogue builders with their parameters, run in order on an empty Site, so a case can combine several. An unknown builder or an invalid parameter fails the schema before anything starts.

| Builder                 | Parameters      | State                                                                                    |
| ----------------------- | --------------- | ---------------------------------------------------------------------------------------- |
| `connected-key`         | none            | a connected BFL key and nothing else                                                     |
| `empty-library`         | none            | no generations; seeds nothing and names the state                                        |
| `completed-generations` | `count`, 1 to 6 | a connected key and `count` completed generations, each a draft of its own               |
| `group-in-progress`     | `size`, 2 to 6  | a connected key and one generation group whose members BFL accepted and has not finished |
| `failed-generation`     | none            | a connected key and one generation BFL accepted and then failed                          |

Builders (`src/features/scenarios/lib/`, dispatched by `scenario-builders.ts`) use the Site's own test helpers: `seededStudio` (`src/features/seeding/lib/seeded-studio.ts`) gives the Site's `scenarios` and `toolCalls` a request handler that forwards every fixture request to the running dev server, signed in as the local user (`src/features/seeding/api/site-handler.ts`). The state is therefore written by the app itself, through its MCP tools and RPCs. A builder that needs BFL to behave a certain way selects the behaviour first (`selectBflBehaviour`, over the stand-in's control route `PUT /control/bfl-behaviour`); its jobs keep that behaviour.

The Site's helpers import the Site's aliases, components and assets, which only the Site's toolchain resolves. So the seeding is a Vitest run inside the Site: `seedSite` starts the Site's `vp test` with `seed.vitest.config.ts`, the Site's configuration with `src/features/seeding/lib/seed-runner.ts` as its only test file, and passes the origins and the scenario in the environment. `tests/features/seeding/api/seed-site.test.ts` builds every builder on a real dev server and loads its state through the app's pages.

A case whose state no builder covers seeds the rest inside its spec, through the app's own tools (`callTool` of `src/features/authoring/api/specs/recorded-test.ts`), and sets `usesOneOffBuilder`; the manifest records it.

### Results folder

| File            | Content                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `manifest.json` | `ManifestSchema` (`src/features/results/model/manifest.ts`). Either `{"kind":"nothing-to-test","reason"}`, or `{"kind":"cases","cases","notTested"}`: per case its `id`, `userStory`, `seededState`, `steps`, `usesOneOffBuilder`, `verdict` (`passed`, `failed` or `inconclusive`) and, when present, `explanation`, `video` and `screenshot` (file names in the folder); per planned case that did not run its `userStory` and the `reason` (over the cap, or out of time). |
| `<id>.mp4`      | The recording of the case's last spec run, 1280×720, at most 10 MB.                                                                                                                                                                                                                                                                                                                                                                                                           |
| `<id>.png`      | The screenshot of a failed or inconclusive case.                                                                                                                                                                                                                                                                                                                                                                                                                              |

The folder is the only contract between `run` and `report`.

### Specs

Specs are Playwright tests, one test per file except the capture specs: the hand-written one in `src/features/authoring/api/specs/`, the capture specs in `src/features/capture/api/specs/` (above), Claude's in `generated-specs/` during a run. They import `test` from `src/features/authoring/api/specs/recorded-test.ts`, whose `rest()` holds a state on screen so the recording is readable (the final state rests before the recording ends) and whose `callTool(name, argumentsJson)` calls one MCP tool of the Site as the signed-in user.

## How the Site is captured

`capture` (`src/app/cli/capture-command.ts`) records what the Site looks like and how fast it is, so a rewrite of its frontend can be compared with it: the screenshots are the visual reference and the budget is the most the rewrite may take.

- **States.** `CAPTURE_STATES` (`src/features/capture/model/capture-states.ts`) seeds four states, each on a Site of its own (`onFreshSite`): `no-key` (signed in, no key), `connected-empty` (a key and no images), `library` (three completed images and a failed one) and `groups` (a completed image and a group of three in progress). The capture spec of a state, `src/features/capture/api/specs/<state>.spec.ts`, loads its pages and opens its dialogs: the home page, the library and its favorites, the groups and a group, a result, the connection page with its notices, the viewer with its details, the delete and addition dialogs, and a rejected and an accepted key. A completed group is made the way a user makes one, by repeating a result.
- **Screenshots.** Every page and state is taken in full at the widths of `CAPTURE_VIEWPORTS` (`src/features/capture/model/capture-viewports.ts`: 390, 768, 1024, 1280 and 1600), after its fonts and every image, lazy ones included, have loaded and no image's last load failed (`settlePageImages` in `src/features/capture/api/specs/page-images.ts`, for at most 15 seconds: a preview whose first load fails shows nothing while it waits to retry, and a screenshot taken then would hold that blank), with reduced motion and without animations or a caret, as `baseline/<state>/<page>.<width>.png`. Dates and identifiers in them are those of the day of the capture.
- **Budget.** `capture-test.ts` loads every page three times without the browser's cache at 1280×800 and keeps the median of its Web Vitals (`src/features/capture/model/observed-performance.ts`): Largest Contentful Paint, Cumulative Layout Shift, First Contentful Paint, Time to First Byte and Total Blocking Time after the first contentful paint, the lab stand-in for Interaction to Next Paint. An init script (`observePage` in `src/features/capture/api/specs/in-page.ts`) records the page's performance entries as marks from before its first script. Every interaction records the longest event of its interactions as its Interaction to Next Paint. Every same-origin script and stylesheet a page loaded is fetched again and gzipped. `performanceBudget` (`src/features/capture/model/performance-budget.ts`) writes `performance-budget.json`: the gzipped size of every file and of all scripts and all stylesheets, and the vitals and delays by `<state>/<page>`. The dev server serves the Site's built browser bundle, so the sizes are those of production; its timings are those of a local machine, comparable only with a capture on the same machine.

## How the Site is verified

`verify` (`src/app/cli/verify-command.ts`) runs the capture specs with `BROWSER_TESTS_BASELINE_FOLDER` set (`BASELINE_FOLDER_VARIABLE`, `src/features/browser/model/spec-environment.ts`). With it, the Playwright configuration reads the screenshots from that folder and never updates them, and every page check (`src/features/capture/model/page-checks.ts`) compares the page with Playwright's `toHaveScreenshot` (at most 0.5% of the pixels may differ, `SCREENSHOT_TOLERANCE`, for the font rasterisation and image decoding of two runs) and runs `@axe-core/playwright` with the WCAG 2.0 and 2.1 A and AA and the WCAG 2.2 AA tags (`WCAG_22_AA`). `verificationProblems` (`src/features/capture/model/verification.ts`) then lists every page check's problems under `<state>/<page>.<width>`, every load or interaction the budget holds that the capture did not reach, and every measure over its budget.

## In continuous integration

The `browser` job of `.github/workflows/ci.yml` runs on every push and pull request: it installs Chromium and runs `run` (the fixed case, whose verdict must be `passed`), the seeding tests (`tests/features/seeding/`), `e2e` and `verify` without `--timings`, and uploads the results folder when a step fails. The screenshots are compared with the committed baseline, so a runner whose fonts render differently from the machine that captured it shows as a screenshot difference.

## How results are reported

`report` reads the manifest (`readManifest` in `src/features/results/api/results-folder.ts`) and renders it with `reportComment` (`src/features/report/model/report-comment.ts`): a summary table of every case and every planned case that did not run, then one collapsible section per case with its user story, seeded state, steps, verdict, explanation and recording. A failed case is expanded, the others are collapsed; a case that used a one-off builder says so. A manifest with nothing to test renders as one line.

- **Sticky.** The comment starts with the hidden marker `REPORT_MARKER`. `upsertComment` (`src/features/pull-request/api/pull-request-comments.ts`) replaces the pull request's first comment that the reporting account wrote and that starts with it, and adds a comment only when there is none, through `gh api` with `GH_TOKEN` or the user's own login. A comment of another account that starts with the marker is never taken over.
- **Recordings.** `placeVideos` (`src/features/report/lib/report-videos.ts`) places each recording with `placeVideo` (`src/features/report/model/video-placement.ts`), uploading nothing when `--out` is given: inline when it was uploaded and is within 10 MB, as its bare URL alone in a paragraph, which is what makes GitHub render a player; otherwise as a link to the workflow artifact given with `--artifact-url`. `VideoUploads` (`src/features/report/api/video-uploads.ts`) uploads a recording with `gh api` to the endpoint GitHub's CLI uses for `--attach` (`https://uploads.github.com/user-attachments/assets`, filed under the repository's id) and returns its URL. The token needs write access to the repository's contents and pull requests; the workflow's own token is refused (issue #10). A failed upload is printed on standard error and leaves that recording to the artifact; the rest of the report still goes out. GitHub plays an uploaded video only for people with access to the repository.
- **Local.** `--out <file>` writes the rendered report and makes no GitHub call: nothing is uploaded and nothing is posted.

## How a pull request is planned

`plan --pr <number>`, and `run --pr <number>` before it runs anything, reads the pull request's title, body and diff with GitHub's CLI (`src/features/pull-request/api/pull-requests.ts`) and has Claude propose test cases (`src/features/plan/lib/planner.ts`).

- **Claude** runs through Effect's AI modules (`src/features/claude/api/claude.ts`): a `Chat` on the Anthropic provider (`@effect/ai-anthropic`), authenticated with `ANTHROPIC_API_KEY`; the default model is `claude-sonnet-5-5` (`--model`). Claude explores for at most `MAX_TURNS` (60) rounds with three read-only tools, `read_file` (a PNG or JPEG is shown as an image), `list_files` and `search_files` (`git grep`), defined in `src/features/claude/model/file-tools.ts` and handled in `src/features/claude/api/file-tool-handlers.ts`; each reads only inside the checkout and a scratch folder (`readableRoot`, `src/features/claude/model/file-access.ts`), with links resolved first, and `read_file` refuses a file of the checkout that Git ignores outside `node_modules` (local secrets such as `.dev.vars` and `.env`). It runs no command and writes no file: it then gives its answer through structured output, decoded through the task's schema. The pull request is written into the scratch folder for it to read.
- **The answer** is structured output forced into the JSON Schema of `CandidatePlanSchema` (`src/features/plan/model/plan.ts`) and decoded through it: per case an id, a user story, the scenario to seed (catalogue builders with parameters), the seeded state in words, the fake BFL's behaviour, the steps with their expected outcomes, whether the spec seeds state of its own, and, for a case that covers a `## Test plan` item, that item verbatim (`testPlanItem`). The schema's descriptions are how Claude learns the catalogue and the behaviours; the rules it plans under are `PLANNING_INSTRUCTIONS` (`src/features/plan/model/planning-instructions.ts`). An answer that does not decode, or a session that ends without one, fails the command; no partial plan is printed.
- **The test plan is binding.** Every list item of a `## Test plan` section in the body (`src/features/plan/model/test-plan-section.ts`) must be covered by a case that quotes it; a plan that leaves one out is rejected, and such a pull request is never "nothing to test".
- **The cap** (`--max-cases`, 5 by default) is applied in code (`selectCases` in `src/features/plan/model/case-selection.ts`): the test plan's cases always run, Claude's own cases fill what the cap leaves in the order it ranked them, and the rest is listed under `notTested`.
- A pull request without a user-visible change yields `{"kind":"nothing-to-test","reason":"…"}`. Claude answers it as `{"nothingToTest":"…"}` and a plan as `{"cases":[…]}`, each under a key of its own: structured output fixes the keys of each branch in their order, so a `kind` both branches hold at different places would let Claude's first key commit it to the wrong branch (it then filled the "nothing to test" branch with a placeholder reason). `CandidatePlanSchema` decodes both into the plan with its `kind`.

## In pull requests

`.github/workflows/browser-tests.yml` ties the CLI to pull requests. It runs when the `browser-test` label is added to a pull request that changes `apps/site/`, on every push while the label is set (a new push cancels the run in progress; an event the test job skips, such as another label, cancels nothing), and manually for a chosen pull request of this repository, never a fork's, with the case cap, the time limit (at most 30 minutes) and the model as inputs. Pull requests that change only other paths, and Dependabot's, do not run.

| Job      | Checks out         | Access                               | Does                                                                               |
| -------- | ------------------ | ------------------------------------ | ---------------------------------------------------------------------------------- |
| `test`   | the pull request   | read-only token, `ANTHROPIC_API_KEY` | `run --pr`, then uploads the results folder as the artifact `browser-test-results` |
| `report` | the default branch | `BROWSER_TESTS_TOKEN`                | downloads the artifact and runs `report --pr` with the artifact's URL              |

The `report` job runs no code of the pull request: its CLI comes from the default branch and reads the results as data, through the manifest's schema. In the `test` job, the dev server, the seeding and Playwright run without the CLI's secrets (`WITHHELD_SECRETS`, `src/shared/model/withheld-secrets.ts`: `ANTHROPIC_API_KEY`, `GH_TOKEN`, `GITHUB_TOKEN`), so a spec steered by the pull request cannot read them. The result is advisory: a failed or inconclusive case shows in the comment and both jobs succeed; a job fails only when the run could not be carried out.

`BROWSER_TESTS_TOKEN` is a repository secret holding a fine-grained personal access token limited to this repository, with Contents and Pull requests: read and write. Only the `report` job sees it; it uploads the recordings and posts the comment, which therefore appears under the token owner's name. The run needs the `browser-test` label and the `ANTHROPIC_API_KEY` and `BROWSER_TESTS_TOKEN` secrets to exist; without `BROWSER_TESTS_TOKEN` the `report` job cannot post and fails.

## How the Worker is kept off the internet

`site-overlay.config.ts` (at the package root) is the Vite configuration the dev server runs with: the Site's own `vite.config.ts` plus one plugin (`src/app/vite/outbound-redirect-plugin.ts`). In the Worker's Vite environment the plugin prepends an import to the Site's Worker entry, `apps/site/src/app/worker.ts`; the imported module replaces the Worker's global `fetch` with `redirectedFetch` (`src/app/vite/outbound-redirects.ts`) before the application loads:

- a request to `bfl.ai` or one of its subdomains goes to the stand-in with the same method, headers, body, path and query;
- a request to `oaiusercontent.com` or one of its subdomains (chat attachments) goes to the stand-in below `/chat-files`;
- a request to any other host is refused.

The Site's source and its `dev` and `build` scripts are untouched, so the BFL client, its URL guard and its key header run exactly as they ship. `@cloudflare/vite-plugin` exposes no outbound hook of its own (issue #11 records the investigation).

The stand-in (`src/features/stand-in/lib/stand-in-server.ts`) listens on a free loopback port and serves:

| Routes                                                                | Module                                                | Answers                                                                           |
| --------------------------------------------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------- |
| `/v1/credits`, `/v1/flux-3-image`, `/v1/get_result`, `/results/:file` | `src/features/bfl/lib/fake-bfl-routes.ts`             | The fake BFL, as its script says (below). Every result is the canned image.       |
| `/chat-files/*`                                                       | `src/features/stand-in/lib/fake-chat-files-routes.ts` | The canned image for every attachment.                                            |
| `PUT /control/bfl-behaviour`                                          | `src/features/bfl/lib/bfl-script-routes.ts`           | Selects the fake BFL's behaviour; used by the seeding; the Worker never calls it. |

The canned image is `assets/canned-result.png` (1024×768), so the same case shows the same picture on every run.

### Fake BFL behaviours

The fake BFL accepts every key except `invalid-bfl-test-key` (`INVALID_BFL_KEY`), which it refuses with HTTP 403 under every behaviour. `BflScript` (`src/features/bfl/lib/bfl-script.ts`) holds the behaviour new generations get; a job keeps the behaviour it was submitted under, so a state seeded under one behaviour stays as it is when another is selected. A case names its behaviour (`bflBehaviour` of `PlannedCaseSchema` in `src/features/plan/model/plan.ts`); `run` seeds the case's scenario, whose builders select what they need, and then selects the case's behaviour before the spec starts.

| Behaviour (`src/features/bfl/model/bfl-behaviour.ts`) | The fake BFL                                                  | The app shows                                                   |
| ----------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------- |
| `success`                                             | accepts the submission; the job is `Ready` at once            | `Ready`, with the image                                         |
| `pending`                                             | accepts the submission; the job stays `Pending`               | `Pending`                                                       |
| `failed`                                              | accepts the submission; the job ends as `Error` with a reason | `Error`                                                         |
| `moderated`                                           | accepts the submission; the job ends as `Content Moderated`   | `Content Moderated`                                             |
| `insufficient-credits`                                | refuses the submission with HTTP 402                          | `Rejected`                                                      |
| `invalid-key`                                         | as `success`; the case enters the designated invalid key      | "BFL did not accept the key (HTTP 403)." on the connection page |

A job the fake never accepted polls as `Task not found`.

## Code rules

The package follows `apps/site/CONVENTIONS.md` and lints with the Studio's shared preset and house rules, which `vite.config.ts` imports from the workspace package `@studio/oxlint-config` (`STUDIO_LINT` from `@studio/oxlint-config/preset`, `RESTRICTED_GLOBALS` from `@studio/oxlint-config/effect-replacements`). Turborepo reruns this package's `lint` and `test` when the Site's files change (`^transit` in `turbo.json`) and runs the Site's `css:types` first, because the type check reaches the Site's typed CSS modules. The differences:

- Modules import each other through the package's subpath imports `#src/*` and `#tests/*` with the `.ts` extension, which Node resolves without a build step. `tsconfig.json` extends `@studio/typescript-config/node.json` and adds the Site's `studio:assets` declaration through the Site package's `studio-assets` export. The seeding modules import the Site's test helpers through the Site package's `exports` (`@studio/site/tests/helpers/*`); the root `npm run check` runs `turbo boundaries`, which rejects imports that leave the package by a relative path.
- Specs (the `specs/` folders below `src/features/*/api/` and `src/shared/api/`) use Playwright's Promise-based API with `async` functions.
- `src/` is local tooling like the Site's `scripts/`: the CLI entry runs its own effects, and failures cross no wire.
- `src/` follows the one source layout (`docs/adr/0007-one-source-layout.md`): `app/` holds the CLI (`app/cli.ts`, its commands in `app/cli/`) and the Vite plugin the dev server loads (`app/vite/`), `features/<slice>/` the slices with their `model`, `lib` and `api` segments, `shared/` what no slice owns; the Playwright specs and their helpers sit in `specs/` folders below an `api` segment, and the three configuration files Vite, Vitest and Playwright load (`site-overlay.config.ts`, `seed.vitest.config.ts`, `playwright.config.ts`) sit at the package root.
- `tests/` mirrors `src/`: `tests/<path>/<module>.test.ts` tests `src/<path>/<module>.ts`.
- The exemptions, each with its reason, are `PACKAGE_EXEMPTIONS` in `vite.config.ts`.
