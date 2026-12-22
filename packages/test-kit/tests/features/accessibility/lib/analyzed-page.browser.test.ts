import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { analyzedPage, checkedPage } from '#src/features/accessibility/lib/analyzed-page.ts';
import { AxeCheckFailed } from '#src/features/accessibility/lib/axe-failures.ts';
import { BROWSER_CASE_TIMEOUT, scopedBrowser, scopedContext, scopedPage } from '#src/features/browsers/lib/scoped-browser.ts';

/**
 * A page with a button without a name (a WCAG failure) and no first-level heading (a best practice).
 */
const PAGE_URL = `data:text/html,${encodeURIComponent('<!doctype html><html lang="en"><title>Checked</title><main><h3>Skipped a level</h3><button id="nameless"></button></main></html>')}`;

/**
 * The ids of the rules axe reports on the page under the given options.
 */
const reportedRules = Effect.fnUntraced(function* (options: Parameters<typeof analyzedPage>[1]) {
  const browser = yield* scopedBrowser;
  const context = yield* scopedContext(browser, {});
  const page = yield* scopedPage(context, PAGE_URL);

  const results = yield* Effect.promise(() => {
    return analyzedPage(page, options);
  });

  return Array.map(results.violations, ({ id }) => {
    return id;
  });
}, Effect.scoped);

// The live clock, so that the caps of the page waits run out; the file system, where the browser is looked up.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('analyzedPage', (it) => {
  it.effect(
    'reports the WCAG violations of a page, and not the best practices unless asked',
    () => {
      return Effect.gen(function* () {
        const rules = yield* reportedRules({});

        assert.include(rules, 'button-name');
        assert.notInclude(rules, 'page-has-heading-one');
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it.effect(
    'adds the best practices where asked, and leaves out the rules it is told to skip',
    () => {
      return Effect.gen(function* () {
        const rules = yield* reportedRules({
          bestPractices: true,
          skippedRules: ['button-name'],
        });

        assert.include(rules, 'page-has-heading-one');
        assert.notInclude(rules, 'button-name');
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it.effect(
    'fails typed, naming the page, where axe cannot check it',
    () => {
      return Effect.gen(function* () {
        const browser = yield* scopedBrowser;

        // Opened and closed by hand, not for the scope: the page the case checks is a closed one.
        const page = yield* Effect.promise(() => {
          return browser.newPage();
        });

        yield* Effect.promise(() => {
          return page.close();
        });

        const failure = yield* Effect.flip(checkedPage(page, 'https://example.test/closed/'));

        assert.instanceOf(failure, AxeCheckFailed);
        assert.include(failure.message, 'https://example.test/closed/');
      });
    },
    BROWSER_CASE_TIMEOUT,
  );
});
