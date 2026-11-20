# Browser tests

A CLI that tests the Studio Site in a browser: it runs the Site's dev server with the mock sign-in and a stand-in that answers every outbound request of the Worker, so no call reaches BFL and no credits are spent, seeds the state a test case needs, runs the case in a recorded browser and writes the results. It is development tooling: nothing here is a dependency of `site/` or part of what the Site publishes.

## Usage

The CLI runs TypeScript directly on Node.js 26 (see `site/.node-version`) and needs the Site's dependencies installed, because it starts the Site's own `vp dev`.

```sh
npm ci --prefix ../site
npm ci
npx playwright install --only-shell chromium   # once, for `run`
npm run browser-tests -- serve                 # the Site on http://localhost:5173
npm run browser-tests -- serve --port 5199 --bfl-behaviour failed
npm run browser-tests -- serve --scenario '[{"builder":"completed-generations","count":2}]'
npm run browser-tests -- run                   # the test cases, into ./results
npm run browser-tests -- run --results out --port 5199
npm run browser-tests -- plan --pr 42            # needs ANTHROPIC_API_KEY and a gh login or GH_TOKEN
npm run browser-tests -- plan --pr 42 --max-cases 3 --model claude-opus-5-5
npm run check                                  # format check, house lint rules, type check, tests
```

| Command | What it does                                                                                                                                                                                                                                                                                                                                                     |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `serve` | Starts the stand-in and the Site's dev server and prints the sign-in URL. Any key of at least 8 characters connects, except the designated invalid one; generations go as `--bfl-behaviour` says (`success` by default). `--scenario` seeds the app with builders of the catalogue (below), after emptying the local storage. `Ctrl+C` stops both, with workerd. |
| `run`   | Runs every test case and writes the results folder. A failed case is a result and the command still succeeds; it fails, with the tool's output, only when a case could not be run (the Site did not start, the seeding or the browser broke).                                                                                                                    |
| `plan`  | Prints the test cases Claude would run for a pull request, as JSON validated by `PlanSchema`, and runs nothing.                                                                                                                                                                                                                                                  |

The dev server keeps its R2 state in `site/.wrangler/state`, the same directory `npm run dev` of the Site uses. `run` empties that directory before every case.

## How a case runs

A case (`src/cases/test-case.ts`) names a user story, a scenario, its steps and a spec. The cases of a run are `CASES` in `src/commands/run-command.ts`: the hand-written `FIXED_CASE` (`src/cases/fixed-case.ts`). For each case, `runCase` (`src/run/case-run.ts`):

1. empties the Site's local storage (`src/site/site-state.ts`) and starts the dev server against the stand-in;
2. seeds the case's scenario (`src/seeding/seed-site.ts`);
3. runs the case's spec from `src/specs/` with Playwright (`src/browser/spec-run.ts`): one signed-in Chromium at 1280×720, recorded from its first frame;
4. encodes the recording as H.264 MP4 into the results folder (`src/video/mp4-encoding.ts`), stepping the quality down until the file is within 10 MB, and copies the screenshot of a failure.

The dev server stops when the case ends, so every case starts from empty storage.

### Seeding

A scenario (`ScenarioSchema` in `src/scenarios/scenario.ts`) is a list of catalogue builders with their parameters, run in order on an empty Site, so a case can combine several. An unknown builder or an invalid parameter fails the schema before anything starts.

| Builder                 | Parameters      | State                                                                                    |
| ----------------------- | --------------- | ---------------------------------------------------------------------------------------- |
| `connected-key`         | none            | a connected BFL key and nothing else                                                     |
| `empty-gallery`         | none            | no generations; seeds nothing and names the state                                        |
| `completed-generations` | `count`, 1 to 6 | a connected key and `count` completed generations, each a draft of its own               |
| `batch-in-progress`     | `size`, 2 to 6  | a connected key and one generation group whose members BFL accepted and has not finished |
| `failed-generation`     | none            | a connected key and one generation BFL accepted and then failed                          |

Builders (`src/scenarios/`, dispatched by `scenario-builders.ts`) use the Site's own test helpers: `seededStudio` (`src/seeding/seeded-studio.ts`) gives the Site's `scenarios` and `toolCalls` a request handler that forwards every fixture request to the running dev server, signed in as the local user (`src/seeding/site-handler.ts`). The state is therefore written by the app itself, through its MCP tools and RPCs. A builder that needs BFL to behave a certain way selects the behaviour first (`selectBflBehaviour`, over the stand-in's control route `PUT /control/bfl-behaviour`); its jobs keep that behaviour.

The Site's helpers import the Site's aliases, components and assets, which only the Site's toolchain resolves. So the seeding is a Vitest run inside the Site: `seedSite` starts the Site's `vp test` with `src/seeding/seed.vitest.config.ts`, the Site's configuration with `src/seeding/seed-runner.ts` as its only test file, and passes the origins and the scenario in the environment. `tests/seeding/seed-site.test.ts` builds every builder on a real dev server and loads its state through the app's pages.

A case whose state no builder covers seeds the rest inside its spec, through the app's own tools, and sets `usesOneOffBuilder`; the manifest records it.

### Results folder

| File            | Content                                                                                                                                                                                                                                            |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `manifest.json` | `ManifestSchema` (`src/results/manifest.ts`): per case its `id`, `userStory`, `seededState`, `steps`, `usesOneOffBuilder`, `verdict` (`passed` or `failed`) and, when present, `explanation`, `video` and `screenshot` (file names in the folder). |
| `<id>.mp4`      | The recording of the case, 1280×720, at most 10 MB.                                                                                                                                                                                                |
| `<id>.png`      | The screenshot of a failed case.                                                                                                                                                                                                                   |

The folder is the only contract between `run` and the `report` command.

### Specs

Specs are Playwright tests in `src/specs/`, one test per file. They import `test` from `src/specs/recorded-test.ts`, whose `rest()` holds a state on screen so the recording is readable; the final state rests before the recording ends.

## How a pull request is planned

`plan --pr <number>` reads the pull request's title, body and diff with GitHub's CLI (`src/pull-request/pull-requests.ts`) and has Claude propose test cases (`src/plan/planner.ts`).

- **Claude** runs through the Agent SDK (`src/claude/claude.ts`), authenticated with `ANTHROPIC_API_KEY`; the default model is `claude-sonnet-5-5` (`--model`). It gets only the file tools, no settings or memory of the machine, and every tool call is decided by `decideToolCall` (`src/claude/file-access.ts`): reading inside the checkout and a scratch folder, writing inside the scratch folder only, nothing else. The pull request is written into the scratch folder for it to read.
- **The answer** is structured output forced into the JSON Schema of `CandidatePlanSchema` (`src/plan/plan.ts`) and decoded through it: per case an id, a user story, the scenario to seed (catalogue builders with parameters), the seeded state in words, the fake BFL's behaviour, the steps with their expected outcomes, and whether the spec seeds state of its own. The schema's descriptions are how Claude learns the catalogue and the behaviours; the rules it plans under are `PLANNING_INSTRUCTIONS` (`src/plan/planning-instructions.ts`). An answer that does not decode, or a session that ends without one, fails the command; no partial plan is printed.
- **The test plan is binding.** Every list item of a `## Test plan` section in the body (`src/plan/test-plan-section.ts`) must be covered by a case that quotes it; a plan that leaves one out is rejected, and such a pull request is never "nothing to test".
- **The cap** (`--max-cases`, 5 by default) is applied in code (`selectCases` in `src/plan/case-selection.ts`): the test plan's cases always run, Claude's own cases fill what the cap leaves in the order it ranked them, and the rest is listed under `notTested`.
- A pull request without a user-visible change yields `{"kind":"nothing-to-test","reason":"…"}`.

## How the Worker is kept off the internet

`src/site/site-overlay.config.ts` is the Vite configuration the dev server runs with: the Site's own `vite.config.ts` plus one plugin (`src/site/outbound-redirect-plugin.ts`). In the Worker's Vite environment the plugin prepends an import to `src/app/worker.ts`; the imported module replaces the Worker's global `fetch` with `redirectedFetch` (`src/site/outbound-redirects.ts`) before the application loads:

- a request to `bfl.ai` or one of its subdomains goes to the stand-in with the same method, headers, body, path and query;
- a request to `oaiusercontent.com` or one of its subdomains (chat attachments) goes to the stand-in below `/chat-files`;
- a request to any other host is refused.

The Site's source and its `dev` and `build` scripts are untouched, so the BFL client, its URL guard and its key header run exactly as they ship. `@cloudflare/vite-plugin` exposes no outbound hook of its own (issue #11 records the investigation).

The stand-in (`src/site/stand-in-server.ts`) listens on a free loopback port and serves:

| Routes                                                                | Module                               | Answers                                                                            |
| --------------------------------------------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------- |
| `/v1/credits`, `/v1/flux-3-image`, `/v1/get_result`, `/results/:file` | `src/bfl/fake-bfl-routes.ts`         | The fake BFL, as its script says (below). Every result is the canned image.        |
| `/chat-files/*`                                                       | `src/chat/fake-chat-files-routes.ts` | The canned image for every attachment.                                             |
| `PUT /control/bfl-behaviour`                                          | `src/bfl/bfl-script-routes.ts`       | Selects the fake BFL's behaviour; used by the seeding, unreachable for the Worker. |

The canned image is `assets/canned-result.png` (1024×768), so the same case shows the same picture on every run.

### Fake BFL behaviours

The fake BFL accepts every key except `invalid-bfl-test-key` (`INVALID_BFL_KEY`), which it refuses with HTTP 403 under every behaviour. `BflScript` (`src/bfl/bfl-script.ts`) holds the behaviour new generations get; a job keeps the behaviour it was submitted under, so a state seeded under one behaviour stays as it is when another is selected. A case names its behaviour (`bflBehaviour` in `src/cases/test-case.ts`); `run` seeds the case's scenario, whose builders select what they need, and then selects the case's behaviour before the spec starts.

| Behaviour (`src/bfl/bfl-behaviour.ts`) | The fake BFL                                                  | The app shows                                                   |
| -------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------- |
| `success`                              | accepts the submission; the job is `Ready` at once            | `Ready`, with the image                                         |
| `pending`                              | accepts the submission; the job stays `Pending`               | `Pending`                                                       |
| `failed`                               | accepts the submission; the job ends as `Error` with a reason | `Error`                                                         |
| `moderated`                            | accepts the submission; the job ends as `Content Moderated`   | `Content Moderated`                                             |
| `insufficient-credits`                 | refuses the submission with HTTP 402                          | `Rejected`                                                      |
| `invalid-key`                          | as `success`; the case enters the designated invalid key      | "BFL did not accept the key (HTTP 403)." on the connection page |

A job the fake never accepted polls as `Task not found`.

## Code rules

The package follows `site/CONVENTIONS.md` and lints with the Site's configuration and house rules, loaded from `../site` by `vite.config.ts`. The differences:

- Modules import each other through the package's subpath imports `#src/*` and `#tests/*` with the `.ts` extension, which Node resolves without a build step; there is no `@/` alias. The seeding modules reach the Site's test helpers by their path.
- Specs (`src/specs/`) use Playwright's Promise-based API with `async` functions.
- `src/` is local tooling like the Site's `scripts/`: the CLI entry runs its own effects, and failures cross no wire.
- `tests/` mirrors `src/`: `tests/<path>/<module>.test.ts` tests `src/<path>/<module>.ts`.
- The exemptions, each with its reason, are `PACKAGE_EXEMPTIONS` in `vite.config.ts`.
