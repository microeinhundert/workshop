# @microeinhundert/browser-tests

Browser tests of any page a browser can open: a deployed site, a dev server, a Cloudflare Worker under `wrangler dev`, a static folder behind any server. It runs on Playwright's own test runner and checks each page in Chromium, at each viewport width. A test fails on:

- an error the page throws or logs, a request that fails, or a 4xx or 5xx response;
- what axe finds against WCAG 2.2 AA;
- a full-page screenshot that differs from its baseline, where baselines are set.

The package is private: a workspace uses it through a dependency entry.

## Usage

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

## Reference

### `browser-tests check <url>`

Checks each `--page` of the URL (`/` where none is given) and exits with Playwright's exit code. Its report and the artifacts of failed checks go into `--output` (`browser-tests-results` in the working directory). `--help` lists the flags. They mirror the options below, except:

- `--skip-accessibility` turns the axe check off.
- `--update-baselines` writes the screenshots that differ from their baselines instead of failing.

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

## Limits

- Only Chromium runs, in the build the pinned Playwright wants or the newest one installed beside it.
- Screenshots differ between platforms, so baselines are kept per platform: a baseline written on macOS does not check a run on Linux CI.
- The package serves no pages itself: a page that needs a build or a server needs a `start` command or a running server.

## Development

The tests start Chromium and a small fixture site, so a run needs Playwright's Chromium installed (`npx playwright install chromium`, or the build in `/opt/pw-browsers` of a cloud session) and takes about half a minute. See [`AGENTS.md`](AGENTS.md).
