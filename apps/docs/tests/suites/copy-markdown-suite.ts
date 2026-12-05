import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, Option, pipe, String } from 'effect';
import { HttpServer } from 'effect/http';
import type { BrowserContext } from 'playwright';
import { SITE_BASE } from 'virtual:docs-site';

import { docsSource } from '#src/shared/lib/docs-source.ts';
import { markdownUrl } from '#src/shared/model/site-paths.ts';
import { scopedBrowser, scopedContext, scopedPage } from '#tests/helpers/accessibility.ts';
import { builtPagePaths } from '#tests/helpers/built-site.ts';
import { builtSiteLayer, servedText } from '#tests/helpers/served-site.ts';
import { settledInTime, waitedInTime, withinTime } from '#tests/helpers/settled-in-time.ts';

/**
 * How long copying every docs page may take: some 60 pages, one at a time, since they share the clipboard.
 */
const COPY_TIMEOUT = Duration.toMillis(Duration.minutes(10));

/**
 * How long a page's button may take to fetch its Markdown and say it copied it: 10 s, since the largest pages (the
 * reference of the built-in Policies) took over 3 s while the root check ran the other packages' tests beside this one.
 */
const COPIED_TIMEOUT = Duration.toMillis(Duration.seconds(10));

/**
 * How long React may take to hydrate a page's "Copy Markdown" button on a loaded machine: the server-rendered button
 * takes clicks before that, which do nothing.
 */
const HYDRATED_TIMEOUT = Duration.seconds(15);

/**
 * What holds in the page once React has hydrated its "Copy Markdown" button: React puts its props on a DOM node it hydrated.
 */
const HYDRATED_BUTTON = "Array.from(document.querySelectorAll('button')).some((button) => button.textContent === 'Copy Markdown' && Object.keys(button).some((key) => key.startsWith('__reactProps$')))";

/**
 * How long a page's "Copy Markdown" button may take to show up and take the click.
 */
const CLICK_TIMEOUT = Duration.seconds(3);

/**
 * How long reading the clipboard back may take, a `page.evaluate` that takes no timeout of its own.
 */
const CLIPBOARD_TIMEOUT = Duration.seconds(3);

/**
 * What the clipboard holds after clicking a page's "Copy Markdown" button, none when the button never says it copied.
 */
const copiedMarkdown = Effect.fn('copiedMarkdown')(function* (context: BrowserContext, url: string) {
  const page = yield* scopedPage(context, url);

  // The network going idle does not mean React has hydrated: a click on the server-rendered button before that is lost,
  // and the button never says it copied. React puts its props on a DOM node once it hydrates it.
  yield* waitedInTime({
    awaited: 'the "Copy Markdown" button to be hydrated',
    page: url,
    timeout: HYDRATED_TIMEOUT,
    wait: (timeout) => {
      // A source string, since the test transform renames the `Array` this file imports from Effect inside a function
      // that runs in the page.
      return page.waitForFunction(HYDRATED_BUTTON, undefined, {
        timeout,
      });
    },
  });

  yield* waitedInTime({
    awaited: 'the "Copy Markdown" button to take a click',
    page: url,
    timeout: CLICK_TIMEOUT,
    wait: (timeout) => {
      return page
        .getByRole('button', {
          exact: true,
          name: 'Copy Markdown',
        })
        .click({
          timeout,
        });
    },
  });

  // The button says it copied once the clipboard holds the Markdown; it never does when fetching the Markdown fails.
  const copied = yield* settledInTime(() => {
    return page
      .getByRole('button', {
        exact: true,
        name: 'Copied Markdown',
      })
      .waitFor({
        timeout: COPIED_TIMEOUT,
      });
  });

  if (!copied) {
    return Option.none();
  }

  const text = yield* Effect.promise(() => {
    return page.evaluate(() => {
      return navigator.clipboard.readText();
    });
  }).pipe(
    withinTime({
      awaited: 'the clipboard to be read',
      page: url,
      timeout: CLIPBOARD_TIMEOUT,
    }),
  );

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

/**
 * Registers the suite that clicks "Copy Markdown" on every docs page of the built sub-site and compares what it copied with the Markdown served: every page the docs source lists must be built.
 */
export const copyMarkdownSuite = () => {
  // The live clock, so that the caps of the page waits (`withinTime`) run out.
  layer(builtSiteLayer, {
    excludeTestServices: true,
  })('The built site in a browser', (it) => {
    it.effect(
      'copies the Markdown the site serves of every docs page with its "Copy Markdown" button',
      () => {
        return Effect.gen(function* () {
          const paths = yield* builtPagePaths;
          const docsPaths = Array.filter(paths, String.startsWith('docs'));
          const browser = yield* scopedBrowser;
          const origin = yield* HttpServer.addressFormattedWith(Effect.succeed);

          const context = yield* scopedContext(browser, {
            permissions: ['clipboard-read', 'clipboard-write'],
          });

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

          assert.isAtLeast(docsPaths.length, docsSource.getPages().length);
          assert.deepStrictEqual(Array.flatten(problems), []);
        });
      },
      COPY_TIMEOUT,
    );
  });
};
