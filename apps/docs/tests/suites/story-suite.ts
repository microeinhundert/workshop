import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { BROWSER_CASE_TIMEOUT, scopedBrowser, scopedContext, scopedPage, waitedInTime } from '@microeinhundert/test-kit/browsers';
import { Duration, Effect, MutableRef, pipe, String } from 'effect';
import { HttpServer } from 'effect/http';
import type { BrowserContext, BrowserContextOptions, Page } from 'playwright';
import { SITE_BASE, STORYBOOK_BASE, STORYBOOK_URL } from 'virtual:docs-site';

import { PHONE_WIDTH } from '#tests/helpers/phone-browser.ts';
import { builtSiteLayer } from '#tests/helpers/served-site.ts';

/**
 * How long a story may take to be shown.
 */
const SHOWN_TIMEOUT = Duration.seconds(10);

/**
 * What a page's place for a story is measured by.
 */
const STORY = '[data-story]';

/**
 * The address of a story in the Storybook online.
 */
const ONLINE_STORY = new RegExp(`^${RegExp.escape(STORYBOOK_URL)}\\?path=/story/[a-z\\d-]+$`, 'u');

/**
 * A stand-in for the frame of the Storybook, with a button a reader could reach.
 * It tells the window round it what the Storybook tells once a story is drawn.
 */
const DRAWN_STORY = unindent`
  <!doctype html>
  <title>A story</title>
  <button type="button">Start</button>
  <script>
    parent.postMessage(JSON.stringify({ key: 'storybook-channel', event: { type: 'storyRendered', args: ['a-story'] } }), '*');
  </script>
`;

/**
 * A browser context of a phone's width, with the given options besides.
 */
const phoneContext = Effect.fn('phoneContext')(function* (options: BrowserContextOptions) {
  const browser = yield* scopedBrowser;

  return yield* scopedContext(browser, {
    ...options,
    viewport: {
      height: 800,
      width: PHONE_WIDTH,
    },
  });
});

/**
 * The page at a path of the site, opened in the context.
 */
const openedPage = Effect.fn('openedPage')(function* (context: BrowserContext, path: string) {
  const url = yield* HttpServer.addressFormattedWith((origin) => {
    return Effect.succeed(pipe(origin, String.concat(SITE_BASE), String.concat(path)));
  });

  return yield* scopedPage(context, url);
});

/**
 * Puts the stand-in where the site has the Storybook's frame, and counts how often it is asked for.
 */
const standIn = Effect.fn('standIn')(function* (context: BrowserContext) {
  const asked = MutableRef.make(0);

  yield* Effect.promise(() => {
    return context.route(`**${STORYBOOK_BASE}iframe.html*`, (route) => {
      MutableRef.increment(asked);

      return route.fulfill({
        body: DRAWN_STORY,
        contentType: 'text/html',
      });
    });
  });

  return asked;
});

/**
 * Brings the page's first story into the window.
 */
const comeNear = (page: Page) => {
  return Effect.promise(() => {
    return page.locator(STORY).first().scrollIntoViewIfNeeded();
  });
};

/**
 * Waits until the site has answered for the frame of a story.
 */
const untilAnswered = (page: Page) => {
  return waitedInTime({
    awaited: 'the answer for the frame of the story',
    page: page.url(),
    timeout: SHOWN_TIMEOUT,
    wait: (timeout) => {
      return page.waitForResponse(`**${STORYBOOK_BASE}iframe.html*`, {
        timeout,
      });
    },
  });
};

/**
 * Waits until the page's first story is shown.
 */
const untilShown = (page: Page) => {
  return waitedInTime({
    awaited: 'the story to be shown',
    page: page.url(),
    timeout: SHOWN_TIMEOUT,
    wait: (timeout) => {
      return page.locator(STORY).first().getByRole('img').waitFor({
        timeout,
      });
    },
  });
};

/**
 * What a reader has of the page's first story: whether the sentence that stands in for it is to be seen, whether the
 * story is told of as a picture, where its link leads, and how high the page is.
 */
const shownStory = Effect.fn('shownStory')(function* (page: Page) {
  const story = page.locator(STORY).first();

  const [height, isPicture, isSentence, link] = yield* Effect.promise(() => {
    return Promise.all([page.evaluate('document.documentElement.scrollHeight'), story.getByRole('img').isVisible(), story.getByText('If nothing appears here').isVisible(), story.getByRole('link').getAttribute('href')]);
  });

  return {
    height,
    isPicture,
    isSentence,
    link,
  };
});

/**
 * What the tab key leads back to from the link below the page's first story.
 */
const stopBefore = Effect.fn('stopBefore')(function* (page: Page) {
  yield* Effect.promise(() => {
    return page.locator(STORY).first().getByRole('link').focus();
  });
  yield* Effect.promise(() => {
    return page.keyboard.press('Shift+Tab');
  });

  return yield* Effect.promise(() => {
    return page.evaluate('document.activeElement.tagName');
  });
});

/**
 * Registers the suite that opens a docs page whose first story stands well below the start of the page: with the
 * Storybook beside the site, without it and without JavaScript.
 */
export const storySuite = (docsPath: string) => {
  // The live clock, so that the caps of the page waits (`withinTime`) run out.
  layer(builtSiteLayer, {
    excludeTestServices: true,
  })(`The story on /${docsPath}`, (it) => {
    it.effect(
      'loads once the reader comes near it and moves nothing',
      () => {
        return Effect.gen(function* () {
          const context = yield* phoneContext({});
          const asked = yield* standIn(context);
          const page = yield* openedPage(context, docsPath);
          const before = yield* shownStory(page);

          assert.strictEqual(MutableRef.get(asked), 0);
          assert.isTrue(before.isSentence);

          yield* comeNear(page);
          yield* untilShown(page);

          const after = yield* shownStory(page);

          assert.deepStrictEqual(after, {
            ...before,
            isPicture: true,
            isSentence: false,
          });
        });
      },
      BROWSER_CASE_TIMEOUT,
    );

    it.effect(
      'is passed over by the tab key once it is shown',
      () => {
        return Effect.gen(function* () {
          const context = yield* phoneContext({});

          yield* standIn(context);

          const page = yield* openedPage(context, docsPath);

          yield* comeNear(page);
          yield* untilShown(page);

          const stop = yield* stopBefore(page);

          assert.notStrictEqual(stop, 'IFRAME');
        });
      },
      BROWSER_CASE_TIMEOUT,
    );

    it.effect(
      'is a sentence with a link to the Storybook online without the Storybook beside the site',
      () => {
        return Effect.gen(function* () {
          const context = yield* phoneContext({});
          const page = yield* openedPage(context, docsPath);

          yield* Effect.all([untilAnswered(page), comeNear(page)], {
            concurrency: 'unbounded',
          });

          const story = yield* shownStory(page);

          assert.isTrue(story.isSentence);
          assert.isFalse(story.isPicture);
          assert.match(story.link ?? '', ONLINE_STORY);
        });
      },
      BROWSER_CASE_TIMEOUT,
    );

    it.effect(
      'is the same sentence without JavaScript',
      () => {
        return Effect.gen(function* () {
          const context = yield* phoneContext({
            javaScriptEnabled: false,
          });

          const page = yield* openedPage(context, docsPath);
          const story = yield* shownStory(page);

          assert.isTrue(story.isSentence);
          assert.isFalse(story.isPicture);
          assert.match(story.link ?? '', ONLINE_STORY);
        });
      },
      BROWSER_CASE_TIMEOUT,
    );
  });
};
