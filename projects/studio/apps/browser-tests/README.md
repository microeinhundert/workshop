# @microeinhundert/studio-browser-tests

A private CLI that tests the Studio Site in a browser. It runs the Site's dev server with the mock sign-in and a stand-in that answers every outbound request of the Worker, so no call reaches BFL, Wikimedia Commons or Openverse and no credits are spent. It seeds the state a case needs, runs the case in a recorded browser and writes the results. It is development tooling: the Site does not depend on it.

## Usage

The CLI runs TypeScript directly on Node.js (the version of `.node-version` in the repository root). Install from the repository root with `npm ci`, install the browser once, and run the commands through `npm run browser-tests` in this folder or from the repository root, whose script forwards to this one. Either way the command runs in this folder, so a relative path such as `--results out` (default `./results`) is read from here. `--pr` also needs `gh` and `git` on the `PATH`.

```sh
npx playwright install --only-shell chromium   # once, for the commands that run a browser
npm run browser-tests -- serve                 # the Site on http://localhost:5173
npm run browser-tests -- serve --scenario '[{"builder":"completed-generations","count":2}]'
npm run browser-tests -- run                   # the hand-written fixed case, into ./results
npm run browser-tests -- run --pr 42           # Claude's cases for a pull request; needs ANTHROPIC_API_KEY and gh
npm run browser-tests -- verify                # screenshots, axe and recorded texts against the Site's references
npm run browser-tests -- e2e                   # the critical flows
```

Each command's flags are in its `--help`. The video recorder also needs an ffmpeg build: `npx playwright install ffmpeg` where a command stops for it.

## Reference

| Command            | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `serve`            | Starts the stand-in and the Site's dev server and prints the sign-in URL. Any key of at least 8 characters connects, except the designated invalid one. `--scenario` seeds the app after emptying its local storage; `--bfl-behaviour` decides how new generations end (`success` by default); `--no-dev-tools` leaves out the Effect UI DevTools. `Ctrl+C` stops both. It keeps its state in the Site's `.cloudflare/state`, as `npm run dev` does, so do not run both at once. |
| `run`              | Runs test cases and writes the results folder: with `--pr`, the cases Claude plans for that pull request, each with a spec Claude writes; without, the hand-written fixed case. A case that fails or stays inconclusive is a result and the command still succeeds; it fails only when the run could not be carried out. With `--pr` the checkout must be the pull request's code. `--results` empties only a folder that is empty or that a run wrote.                          |
| `plan`             | Prints the cases Claude would run for a pull request, as JSON, and runs nothing. Needs `ANTHROPIC_API_KEY` and a `gh` login or `GH_TOKEN`.                                                                                                                                                                                                                                                                                                                                       |
| `capture`          | Captures every page and state of the Site at every capture width as the visual reference, with the text each page shows, into `screenshots/<state>/` of `--out` (the Site's `tests/browser` by default). `--state` limits it to the named states.                                                                                                                                                                                                                                |
| `verify`           | Captures the same way and compares every page and state with the committed screenshot and recorded text (`--references` picks the folder), and runs axe for WCAG 2.2 AA. It fails with every difference and violation, naming the page and width. `--state <state>` or `--state <state>/<page>` limits it. It writes nothing into the reference folder.                                                                                                                          |
| `e2e`              | Walks the critical flows, each on a Site of its own seeded with its scenario: connecting and removing a key, favoriting and deleting in the viewer, repeating a result into a group, and using the Snapshot Finder's lightbox and keyboard. It fails with every flow that did not pass. `--flow` walks only the named flows; `--output <dir>` keeps each flow's video, screenshot and trace.                                                                                     |
| `bundle-leftovers` | Prints the top-level statements of the Site's unminified browser bundle whose value nothing reads, one line each as `<module>: <first line of its code>`, then their count. Each is either a side effect the page needs or a saving. It starts no Site and writes nothing.                                                                                                                                                                                                       |
| `report`           | Turns a results folder into the report. With `--pr` it becomes the pull request's one browser-tests comment, replacing an earlier one; with `--out <file>` it is written to a file and GitHub is not contacted.                                                                                                                                                                                                                                                                  |

### Seeding

A scenario is a JSON list of builders with their parameters, run in order on an empty Site. An unknown builder or an invalid parameter fails before anything starts. The state is written by the app itself, through its MCP tools and RPCs.

| Builder                 | Parameters      | State                                                                                    |
| ----------------------- | --------------- | ---------------------------------------------------------------------------------------- |
| `connected-key`         | none            | a connected BFL key and nothing else                                                     |
| `empty-library`         | none            | no generations; seeds nothing and names the state                                        |
| `completed-generations` | `count`, 1 to 6 | a connected key and `count` completed generations, each a draft of its own               |
| `group-in-progress`     | `size`, 2 to 6  | a connected key and one generation group whose members BFL accepted and has not finished |
| `failed-generation`     | none            | a connected key and one generation BFL accepted and then failed                          |

### Fake BFL behaviours

The fake BFL accepts every key except `invalid-bfl-test-key`, which it refuses with HTTP 403 under every behaviour. A job keeps the behaviour it was submitted under. Every result is the same canned image, so a case shows the same picture on every run, and a job the fake never accepted polls as `Task not found`.

| Behaviour              | The fake BFL                                                  | The app shows                                                   |
| ---------------------- | ------------------------------------------------------------- | --------------------------------------------------------------- |
| `success`              | accepts the submission; the job is `Ready` at once            | `Ready`, with the image                                         |
| `pending`              | accepts the submission; the job stays `Pending`               | `Pending`                                                       |
| `failed`               | accepts the submission; the job ends as `Error` with a reason | `Error`                                                         |
| `moderated`            | accepts the submission; the job ends as `Content Moderated`   | `Content Moderated`                                             |
| `insufficient-credits` | refuses the submission with HTTP 402                          | `Rejected`                                                      |
| `invalid-key`          | as `success`; the case enters the designated invalid key      | "BFL did not accept the key (HTTP 403)." on the connection page |

The fake Snapshot Finder providers answer too: Commons with the same eight photographs for every search (`Biergarten 1` to `Biergarten 8`), Openverse with none, and the photographs themselves with the canned image. Flickr stays off, and the gallery says so.

### Captured states

`capture` seeds five states, each on a Site of its own: `no-key` (signed in, no key), `connected-empty` (a key and no images), `library` (three completed images and a failed one), `snapshots` (a key, with the Snapshot Finder's providers answered by the stand-in) and `groups` (a completed image and a group of three in progress). Each state's spec loads its pages and opens its dialogs. Every page is taken in full at 390, 768, 1024, 1280 and 1600 px with reduced motion, after its fonts and images have loaded. The comparison of `verify` allows at most 0.5% of the pixels to differ. Dates and identifiers in the screenshots are those of the day of the capture.

### How a case runs

A case is a user story, the scenario to seed, the fake BFL's behaviour and the steps to walk. Each case runs on a Site of its own with empty local storage, signed in, in one recorded Chromium. A passing run settles the case as `passed`. When a run fails, the author judges whether the app or the spec is at fault: the hand-written case always blames the app; Claude reads the spec, Playwright's failure and the screenshot, and either blames the app (`failed`, with its explanation) or repairs the spec and runs it again, at most twice, after which the case is `inconclusive`. A case Claude cannot write or judge is `inconclusive` with the reason. `--time-limit` is the deadline of the whole run, planning included; a case it interrupts or keeps from starting is listed as not tested.

### Results and the report

The results folder holds `manifest.json`, each case's recording as `<id>.mp4` (at most 10 MB) and the screenshot of a failed or inconclusive case as `<id>.png`; it is the only contract between `run` and `report`. The report is a summary table of every case and every planned case that did not run, then one collapsible section per case with its user story, seeded state, steps, verdict, explanation and recording; a failed case is expanded.

### Planning a pull request

`plan --pr` and `run --pr` read the pull request's title, body and diff with `gh` and have Claude (`ANTHROPIC_API_KEY`; `--model`, `claude-sonnet-5-5` by default) propose cases. Claude explores the checkout with read-only tools and runs no command. A pull request without a user-visible change yields no cases. Every list item of the body's `## Test plan` section must be covered by a case that quotes it. `--max-cases` (5 by default) caps the run: the test plan's cases always run, Claude's own fill what the cap leaves in the order it ranked them, and the rest is listed as not tested.

### In continuous integration

- The `browser` job of `.github/workflows/studio.yml` runs on every push to `main` and before every Studio release: `run` (whose verdict must be `passed`), the seeding tests, `e2e` and `verify`, and uploads the results folder when a step fails.
- `.github/workflows/studio-browser-tests.yml` runs only when started by hand (Actions, Studio browser tests), for a pull request number or for the open pull request of the branch it is started on. It refuses the default branch, a branch without an open pull request and a fork's pull request. The case cap, the time limit (at most 30 minutes) and the model are inputs. Its `test` job runs `run --pr` and uploads the results as the artifact `browser-test-results`; its `report` job posts the comment with `BROWSER_TESTS_TOKEN`, a repository secret that holds a fine-grained token limited to this repository with Contents and Pull requests write access, so the comment appears under the token owner's name. The run needs the secrets `ANTHROPIC_API_KEY` and `BROWSER_TESTS_TOKEN`. The result is advisory: a failed or inconclusive case shows in the comment and both jobs succeed.
- A recording within 10 MB is posted inline when it could be uploaded, otherwise as a link to the artifact; GitHub plays an uploaded video only for people with access to the repository.

## Limits

- Do not edit the Site while `capture` or `verify` run. The dev server rebuilds its bundle when a source file changes, and pages loaded afterwards would mix two builds; both commands fail, naming the builds and the pages that loaded each. Run the command again once the Site is left alone.
- `verify` compares against screenshots captured where the Site's system fonts resolve to Inter. On a machine that resolves them to another font every screenshot differs; install `fonts-inter` and `assets/fontconfig/56-prefer-inter.conf` into `/etc/fonts/conf.d/` as the `browser` job does.
- Every outbound request of the Worker goes to the stand-in. A request to a host the stand-in does not know is refused.

## Development

The package's gates run as `npm run lint`, `typecheck` and `test` of this workspace. Its [`AGENTS.md`](AGENTS.md) holds what a contributor needs: where the code deviates from the repository's conventions, how the Sites, seeding and stand-in work, and the traps of the browser builds and of the references.
