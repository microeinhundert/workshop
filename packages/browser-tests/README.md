# @microeinhundert/browser-tests

Browser tests of any page a browser can open: a deployed site, a dev server, a Cloudflare Worker under `wrangler dev`, a static folder behind any server. It runs on Playwright's own test runner and checks each page in Chromium, at each viewport width. A test fails on:

- an error the page throws or logs, a request that fails, or a 4xx or 5xx response;
- what axe finds against WCAG 2.2 AA;
- a full-page screenshot that differs from its baseline, where baselines are set.

It also tests a pull request: Claude plans the cases its change calls for, writes a spec for each, judges every failure and repairs its own specs, and the results become a comment on the pull request.

The package is private: a workspace uses it through a dependency entry.

## Usage

The examples serve a Cloudflare Worker with `wrangler dev`: for pages served another way, give that server's command and address.

Check a URL without writing a spec. The command serves the pages first where `--start` is given:

```sh
npx browser-tests check http://localhost:8787 --start "npx wrangler dev" --page / --page /about
```

For specs of your own, export a Playwright configuration and write the specs as `*.spec.ts` files in its `specs` folder (`specs` beside the configuration file where it is left out):

```ts
// playwright.config.ts
import { defineBrowserTests } from '@microeinhundert/browser-tests';

export default await defineBrowserTests({
  screenshots: {
    baselines: 'baselines',
  },
  start: {
    command: 'npx wrangler dev',
  },
  url: 'http://localhost:8787',
});
```

```ts
// specs/pages.spec.ts
import { browserTest, checkPages } from '@microeinhundert/browser-tests';
import { expect } from '@playwright/test';

checkPages(['/', '/about', { name: 'first-post', path: '/blog/2026/01/hello' }]);

browserTest('the menu opens', async ({ page, visit }) => {
  await visit('/');
  await page.getByRole('button', { name: 'Menu' }).click();

  await expect(page.getByRole('navigation')).toBeVisible();
});
```

Then run `npx playwright test`. Pass `--update-snapshots=changed` to write the missing or differing baselines.

Test a pull request from its checkout, with `ANTHROPIC_API_KEY` set and `gh` signed in (or `GH_TOKEN` set):

```sh
npx browser-tests plan http://localhost:8787 --pr 42 --context browser-tests.md     # the cases, as JSON; runs nothing
npx browser-tests run http://localhost:8787 --pr 42 --start "npx wrangler dev" --context browser-tests.md
npx browser-tests report --pr 42                                                     # the results as the pull request's comment
```

`--context` names a Markdown file that tells Claude what it cannot read in the diff: what the site is, where its code lives, how a visitor gets to a page.

## Reference

### `browser-tests check <url>`

Checks each `--page` of the URL (`/` where none is given) and exits with Playwright's exit code. Its report and the artifacts of failed checks go into `--output` (`browser-tests-results` in the working directory). `--help` lists the flags. They mirror the options below, except:

- `--skip-accessibility` turns the axe check off.
- `--update-baselines` writes the screenshots that differ from their baselines instead of failing.

### `browser-tests plan <url> --pr <n>`

Prints the cases Claude would run for the pull request, as JSON, and runs nothing. Claude (`--model`, `claude-sonnet-5-5` where it is left out) reads the pull request's title, body and diff through GitHub's API and explores the working directory, which must be the pull request's checkout, with read-only tools. A case is a user story, the path it starts on and its steps. A pull request without a change a browser shows yields no cases. Every list item of the body's `## Test plan` section is covered by a case that quotes it. `--max-cases` (5) caps the cases: the test plan's first, Claude's own in the order it ranked them, the rest listed as not tested.

Claude's tools, in `plan` as in `run`, read the checkout and a scratch folder of the task, and what they read goes to the Anthropic API. Of the checkout they do not read Git's own files (every `.git`, a nested repository's and a submodule's too), which can hold credentials such as the token `actions/checkout` keeps there, nor, outside `node_modules`, a file Git ignores, such as `.env` or `.dev.vars`, which a search skips. Where Git cannot say what a repository ignores, a read or a search of it is refused. A listing shows the names of the entries, those of ignored files and `.git` included.

### `browser-tests run <url> --pr <n>`

Plans the cases, then has Claude write a spec for each and runs it in Chromium at 1280 pixels, with the checks of `browserTest`. A passing spec settles the case as `passed`. A failing one is judged by Claude from the spec, Playwright's failure and the screenshot: the site is at fault (`failed`, with the reason), or the spec is and Claude repairs it, at most twice, after which the case is `inconclusive`. `--start`, `--ready-url`, `--header` and `--ignore` work as in `check`; the start command runs once per spec. `--time-limit` (20 minutes) bounds the whole run, planning included, and the cases it cuts are listed as not tested.

The results folder (`--results`, `browser-tests-cases` in the working directory) holds `manifest.json`, each case's Playwright trace as `<id>.zip` and the screenshot of a failed case as `<id>.png`: the only contract between `run` and `report`. A failed case is a result, not a failure of the command, which fails only when the run could not be carried out: Claude being unavailable (a refused key, a spent quota or rate limit, an API or network that keeps failing after every retry) stops it rather than leaving every remaining case inconclusive. `--results` empties only a folder that is empty or that a run wrote.

### `browser-tests report`

Turns a results folder into the report: a summary table, then one collapsible section per case with its user story, start path, steps, verdict and trace, a failed case expanded. With `--pr` it becomes the pull request's one browser-tests comment, replacing an earlier one; `--artifact-url` links the traces to the workflow artifact that holds them. With `--out <file>` it is written to a file and GitHub is not contacted. A trace opens in Playwright's [trace viewer](https://trace.playwright.dev).

### `defineBrowserTests(options)`

Gives the Playwright configuration of a run, as a promise for a configuration file to await. To set anything else Playwright offers, spread it: `export default { ...(await defineBrowserTests(options)), retries: 2 }`. `browserTestsConfigOf` gives the same configuration as an Effect. Every path in the options is relative to the configuration file.

| Option            | What it sets                                                                                                                                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `url`             | The URL every test's paths are relative to.                                                                                                                                                                        |
| `start`           | The command that serves the URL before the tests run, in `cwd`, until `readyUrl` (the URL where it is left out) answers, for at most `timeoutSeconds`. Outside CI, a server that already answers is used as it is. |
| `viewports`       | The viewport widths, one Playwright project each (390, 768 and 1280 where it is left out), 900 pixels high.                                                                                                        |
| `headers`         | The headers every request sends, such as an access token for a preview deployment.                                                                                                                                 |
| `storageState`    | A Playwright storage state file, for pages behind a sign-in.                                                                                                                                                       |
| `accessibility`   | The axe check: `bestPractices` adds axe's best practices, `skippedRules` leaves rules out, and `false` turns the check off.                                                                                        |
| `ignoredProblems` | Texts that leave out the page problems containing them, such as a third-party script's error.                                                                                                                      |
| `screenshots`     | The `baselines` folder, with a subfolder per platform and viewport, and the `tolerance`: the share of pixels allowed to differ (0.005 where it is left out).                                                       |
| `specs`           | The folder of the specs.                                                                                                                                                                                           |
| `output`          | The folder of the HTML report and the failure artifacts (`browser-tests-results` where it is left out).                                                                                                            |

On CI (`CI` set) the run refuses `test.only` and never reuses a running server. Every run emulates reduced motion and keeps a trace and a screenshot of each failed test.

### `browserTest` and `checkPages`

`browserTest` is Playwright's `test` with these fixtures:

- **`pageProblems`** runs in every test without being asked for. It fails the test on the page problems the run does not ignore.
- **`visit(path)`** opens a path of the URL and waits until its fonts and images have settled.
- **`accessibilityProblems()`** gives what axe finds on the page as it is now.

`checkPages(pages)` declares one test per page, named after its path (`/blog/My Post` → `blog-my-post`, `/` → `home`) or after the name given. Each test runs every check of the run, and a failed check does not stop the others.

### Testing a pull request in CI

A project runs `run` and `report` in a workflow of its own, started by hand for a pull request. The `test` job runs the pull request's code, so it gets read-only permissions and the Claude key and nothing that writes; the `report` job runs the default branch's code on the downloaded results and alone holds the token that writes the comment. The tool needs no git credentials, since it reaches GitHub through `gh` with `GH_TOKEN`, so neither checkout keeps the job's token (`persist-credentials: false`); a project whose install or start command needs git credentials is the exception:

```yaml
# .github/workflows/<project>-browser-tests.yml
on:
  workflow_dispatch:
    inputs:
      pr:
        description: Pull request number
        required: true

jobs:
  test:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      pull-requests: read
    steps:
      - uses: actions/checkout@v5
        with:
          ref: refs/pull/${{ inputs.pr }}/head
          persist-credentials: false
      - uses: actions/setup-node@v5
        with:
          node-version-file: .node-version
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      - run: npx browser-tests run http://localhost:8787 --pr ${{ inputs.pr }} --start "npx wrangler dev" --context browser-tests.md
        working-directory: projects/<project>/apps/<site>
        env:
          ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
          GH_TOKEN: ${{ github.token }}
      - uses: actions/upload-artifact@v4
        id: upload
        with:
          name: browser-tests-cases
          path: projects/<project>/apps/<site>/browser-tests-cases
    outputs:
      artifact-url: ${{ steps.upload.outputs.artifact-url }}

  report:
    needs: test
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@v5
        with:
          persist-credentials: false
      - uses: actions/setup-node@v5
        with:
          node-version-file: .node-version
      - run: npm ci
      - uses: actions/download-artifact@v4
        with:
          name: browser-tests-cases
          path: browser-tests-cases
      - run: npx browser-tests report --pr ${{ inputs.pr }} --artifact-url ${{ needs.test.outputs.artifact-url }}
        env:
          GH_TOKEN: ${{ secrets.BROWSER_TESTS_TOKEN }}
```

- Refuse a fork's pull request and the default branch before the `test` job: the job runs the pull request's code with the Claude key.
- The secrets: `ANTHROPIC_API_KEY`, and `BROWSER_TESTS_TOKEN`, a fine-grained token limited to the repository with Pull requests write access (the comment appears under its owner's name).
- The result is advisory: a failed or inconclusive case shows in the comment, and both jobs succeed.

## Limits

- Only Chromium runs, in the build the pinned Playwright wants or the newest one installed beside it.
- Screenshots differ between platforms, so baselines are kept per platform: a baseline written on macOS does not check a run on Linux CI.
- The package serves no pages itself: a page that needs a build or a server needs a `start` command or a running server.
- A planned case starts signed out on a fresh page: a site behind a sign-in needs a `--header` that lets the requests through, or a context file that tells Claude how to sign in.
- `plan` and `run` read the pull request through GitHub, in the repository of the working directory's git remote (or `GH_REPO`).

## Development

The tests start Chromium and a small fixture site, so a run needs Playwright's Chromium installed (`npx playwright install chromium`, or the build in `/opt/pw-browsers` of a cloud session) and takes about half a minute. See [`AGENTS.md`](AGENTS.md).
