# @microeinhundert/browser-tests

This package tests any page that a browser can open: a deployed site, a dev server, or a static folder behind a server. It uses Playwright's own test runner and checks each page in Chromium, at each viewport width. The package is private.

A test fails on:

- an error that the page throws or logs, a request that fails, or a 4xx or 5xx response;
- a problem that axe finds against WCAG 2.2 AA;
- a full-page screenshot that differs from its baseline, if you set baselines.

The package can also test a pull request. Claude plans the cases for the change, writes a spec for each case, judges every failure and repairs its own specs. The results become a comment on the pull request.

## Usage

Add the package as a dependency. The examples serve the pages with a Vite dev server (`npm run dev`, port 5173). For another server, use its command and address.

To check a URL without a spec, use `check`. With `--start`, the command serves the pages first:

```sh
npx --no-install browser-tests check http://localhost:5173 --start "npm run dev" --page / --page /about
```

To write your own specs, export a Playwright configuration. Put the specs as `*.spec.ts` files in its `specs` folder. The default is `specs` beside the configuration file:

```ts
// playwright.config.ts
import { defineBrowserTests } from '@microeinhundert/browser-tests';

export default await defineBrowserTests({
  screenshots: {
    baselines: 'baselines',
  },
  start: {
    command: 'npm run dev',
  },
  url: 'http://localhost:5173',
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

Then run `npx playwright test`. To write the missing or changed baselines, add `--update-snapshots=changed`.

To test a pull request, run these commands in its checkout. Set `ANTHROPIC_API_KEY`, and sign in `gh` or set `GH_TOKEN`:

```sh
npx --no-install browser-tests plan http://localhost:5173 --pr 42 --context browser-tests.md     # the cases, as JSON; runs nothing
npx --no-install browser-tests run http://localhost:5173 --pr 42 --start "npm run dev" --context browser-tests.md
npx --no-install browser-tests report --pr 42                                                     # the results as the pull request's comment
```

`--context` names a Markdown file that tells Claude what the diff does not show: what the site is, where its code is, and how a visitor gets to a page.

## Reference

`--help` lists the flags of each command.

### `browser-tests plan <url> --pr <n>`

This command prints the cases that Claude would run for the pull request, as JSON. It runs no case.

- **What Claude reads.** Claude reads the title, the body and the diff of the pull request through GitHub's API. It explores the working directory with read-only tools. That directory must be the checkout of the pull request.
- **The model.** `--model` sets it. The default is `claude-sonnet-5-5`.
- **What a case is.** A case is a user story, its start path and its steps. If a browser does not show the change, there are no cases.
- **The test plan.** If the body has a `## Test plan` section, a case covers each item of its list and quotes it.
- **The number of cases.** `--max-cases` limits it. The default is 5. The cases of the test plan come first, then Claude's own by rank. The command lists the others as not tested.

In `plan` and `run`, Claude's tools read the checkout and a scratch folder of the task. **What they read goes to the Anthropic API.** The tools refuse two kinds of files:

- The files of Git itself: every `.git`, also of a nested repository or a submodule. They can contain credentials, such as the token that `actions/checkout` keeps there.
- A file that Git ignores, such as `.env` or `.dev.vars`, except in `node_modules`. A search skips these files. If Git cannot say what a repository ignores, the tools refuse to read or search it.

A list of a folder shows all names, also those of `.git` and ignored files.

### `browser-tests run <url> --pr <n>`

This command plans the cases. Then Claude writes a spec for each case, and the command runs it in Chromium at 1280 pixels with the checks of `browserTest`. Each case gets one of these results:

| Result         | Meaning                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------ |
| `passed`       | The spec passed.                                                                           |
| `failed`       | The spec failed, and Claude found that the site is the cause. The result gives the reason. |
| `inconclusive` | The spec itself was wrong, and it still failed after Claude repaired it two times.         |

Claude judges a failure from the spec, Playwright's message and the screenshot.

- `--start`, `--ready-url`, `--header` and `--ignore` work as in `check`. The start command runs once for each spec.
- `--time-limit` limits the whole run, with the planning. The default is 20 minutes. The cases that do not fit are listed as not tested.
- `--results` sets the results folder. The default is `browser-tests-cases` in the working directory. The command empties a folder only if it is empty or if an earlier run wrote it.

The results folder is the only connection between `run` and `report`. It contains `manifest.json`, the Playwright trace of each case as `<id>.zip`, and the screenshot of a failed case as `<id>.png`.

A failed case does not make the command fail. The command fails only if it cannot do the run. For example, it stops when Claude is not available: a refused key, a used quota, a rate limit, or a network that fails after every retry.

### `browser-tests report`

This command turns a results folder into one comment on the pull request. It replaces its earlier comment. The screenshots of failed cases go into the "Artifacts" tab of the pull request. To see the tab, turn on "Pull Request Artifacts" under "Feature preview" in the menu of your GitHub account. If GitHub refuses the screenshots, the command prints the reason and still writes the comment. `--artifact-url` links the traces to the workflow artifact that contains them. With `--out <file>`, it writes the comment to a file and does not contact GitHub.

### `defineBrowserTests(options)`

This function gives the Playwright configuration as a promise. Await it in the configuration file. To set another option of Playwright, spread the result: `export default { ...(await defineBrowserTests(options)), retries: 2 }`. Every path in the options is relative to the configuration file.

- On CI (`CI` is set), the run refuses `test.only` and never uses a server that already runs.
- Every run emulates reduced motion.
- Every run keeps a trace and a screenshot of each failed test.

### Testing a pull request in CI

Run `run` and `report` in a workflow of the project. A person starts it for a pull request.

- **The `test` job** runs the code of the pull request. Give it read-only permissions and the Claude key, and nothing that can write.
- **The `report` job** runs the code of the default branch on the downloaded results. Only this job has the token that writes the comment.
- **`persist-credentials: false`** in both checkouts keeps the token of the job out of the checkout. The tool does not need it, because it reaches GitHub through `gh` with `GH_TOKEN`. Leave the setting out only if the install or start command of the project needs git credentials.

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
      - run: npx --no-install browser-tests run http://localhost:5173 --pr ${{ inputs.pr }} --start "npm run dev" --context browser-tests.md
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
      - run: npx --no-install browser-tests report --pr ${{ inputs.pr }} --artifact-url ${{ needs.test.outputs.artifact-url }}
        env:
          GH_TOKEN: ${{ secrets.BROWSER_TESTS_TOKEN }}
```

- **Refuse the pull request of a fork, and the default branch, before the `test` job.** The job runs that code with the Claude key.
- Set two secrets. The first is `ANTHROPIC_API_KEY`. The second is `BROWSER_TESTS_TOKEN`, a fine-grained token for this repository only, with write access to pull requests. The comment shows the name of the token's owner.
- The result is only advice. Both jobs succeed also if a case failed or is inconclusive. The comment shows it.

## Limits

- Tests run only in Chromium. The package uses the build that the pinned Playwright needs, or the newest one that is installed beside it.
- Screenshots differ between platforms, so each platform has its own baselines. A baseline from macOS does not check a run on Linux.
- The package does not serve pages. If a page needs a build or a server, give a `start` command or start the server yourself.
- A planned case starts on a fresh page and is not signed in. For a site with a sign-in, give a `--header` that lets the requests through, or a context file that tells Claude how to sign in.
- `plan` and `run` read the pull request from the repository of the git remote in the working directory, or from `GH_REPO`.

## Development

The tests need Chromium. Install it once: `npx playwright install chromium`. A cloud session has a build in `/opt/pw-browsers`. A run takes about 30 seconds. Contributors read [`AGENTS.md`](AGENTS.md).
