import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, Function, Option, pipe, String } from 'effect';
import { HttpServer } from 'effect/http';
import type { Browser, BrowserContext } from 'playwright';

import { markdownUrl, SITE_BASE } from '#src/shared/model/docs-site.ts';
import { scopedBrowser } from '#tests/helpers/accessibility.ts';
import { builtPagePaths } from '#tests/helpers/built-site.ts';
import { builtSiteLayer, servedText } from '#tests/helpers/served-site.ts';

/**
 * How long copying every docs page may take: some 60 pages, one at a time, since they share the clipboard.
 */
const COPY_TIMEOUT = Duration.toMillis(Duration.minutes(10));

/**
 * How long a page's button may take to fetch its Markdown and say it copied it.
 */
const COPIED_TIMEOUT = Duration.toMillis(Duration.seconds(3));

/**
 * A browser context that lets a page write the clipboard and read it back, for the scope.
 */
const scopedClipboardContext = (browser: Browser) => {
  return Effect.acquireRelease(
    Effect.promise(() => {
      return browser.newContext({
        permissions: ['clipboard-read', 'clipboard-write'],
      });
    }),
    (context) => {
      return Effect.promise(() => {
        return context.close();
      });
    },
  );
};

/**
 * What the clipboard holds after clicking a page's "Copy Markdown" button, none when the button never says it copied.
 */
const copiedMarkdown = Effect.fn('copiedMarkdown')(function* (context: BrowserContext, url: string) {
  const page = yield* Effect.acquireRelease(
    Effect.promise(() => {
      return context.newPage();
    }),
    (opened) => {
      return Effect.promise(() => {
        return opened.close();
      });
    },
  );

  yield* Effect.promise(() => {
    return page.goto(url, {
      waitUntil: 'networkidle',
    });
  });

  yield* Effect.promise(() => {
    return page
      .getByRole('button', {
        exact: true,
        name: 'Copy Markdown',
      })
      .click();
  });

  // The button says it copied once the clipboard holds the Markdown; it never does when fetching the Markdown fails.
  const copied = yield* Effect.tryPromise({
    catch: Function.constVoid,
    try: () => {
      return page
        .getByRole('button', {
          exact: true,
          name: 'Copied Markdown',
        })
        .waitFor({
          timeout: COPIED_TIMEOUT,
        });
    },
  }).pipe(
    Effect.match({
      onFailure: Function.constFalse,
      onSuccess: Function.constTrue,
    }),
  );

  if (!copied) {
    return Option.none();
  }

  const text = yield* Effect.promise(() => {
    return page.evaluate(() => {
      return navigator.clipboard.readText();
    });
  });

  return Option.some(text);
}, Effect.scoped);

/**
 * What is wrong with what a docs page's button copied, compared with the Markdown the site serves of it.
 */
const copyProblems = (path: string, copied: Option.Option<string>, served: string): readonly string[] => {
  if (Option.isNone(copied)) {
    return [`/${path}: the button copied nothing`];
  }

  if (copied.value !== served) {
    return [`/${path}: the button copied other text than the served Markdown`];
  }

  return [];
};

layer(builtSiteLayer)('The built site in a browser', (it) => {
  it.effect(
    'copies the Markdown the site serves of every docs page with its "Copy Markdown" button',
    () => {
      return Effect.gen(function* () {
        const paths = yield* builtPagePaths;
        const docsPaths = Array.filter(paths, String.startsWith('docs'));
        const browser = yield* scopedBrowser;
        const context = yield* scopedClipboardContext(browser);
        const origin = yield* HttpServer.addressFormattedWith(Effect.succeed);

        const problems = yield* Effect.forEach(
          docsPaths,
          Effect.fnUntraced(function* (path: string) {
            const served = yield* servedText(pipe(markdownUrl(`/${path}`), String.slice(1)));
            const copied = yield* copiedMarkdown(context, pipe(origin, String.concat(SITE_BASE), String.concat(path)));

            return copyProblems(path, copied, served);
          }),
          {
            concurrency: 1,
          },
        );

        assert.isAbove(docsPaths.length, 40);
        assert.deepStrictEqual(Array.flatten(problems), []);
      });
    },
    COPY_TIMEOUT,
  );
});
