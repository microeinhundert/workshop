import { scopedBrowser, scopedContext, scopedPage } from '@microeinhundert/test-kit/browsers';
import { Array, Effect, MutableRef, pipe, String } from 'effect';
import { HttpServer } from 'effect/http';
import type { BrowserContext, BrowserContextOptions, Frame, Page } from 'playwright';

import { FIXTURE_PATH } from '#tests/helpers/fixture-storybook.ts';

/**
 * How a contributor's stylesheet left the note of its story and the page around it. The font is `initial` where the
 * note has the browser's own, whose name differs from one system to the next.
 */
export interface Look {
  readonly color: string;
  readonly font: string;
  readonly overflow: string;
}

/**
 * The look of the story a frame shows, once its note says the given text.
 */
export const lookOf = Effect.fn('lookOf')(function* (frame: Frame, text: string) {
  const note = frame.locator('#storybook-root p', {
    hasText: text,
  });

  return yield* Effect.promise((): Promise<Look> => {
    return note.evaluate((element) => {
      const { color, fontFamily } = getComputedStyle(element);
      const bare = document.createElement('p');
      bare.setAttribute('style', 'all: initial');
      document.body.append(bare);
      const initial = getComputedStyle(bare).fontFamily;
      bare.remove();

      return {
        color,
        font: fontFamily === initial ? 'initial' : fontFamily,
        overflow: getComputedStyle(document.body).overflow,
      };
    });
  });
});

/**
 * Clicks an entry of the sidebar.
 */
export const clickEntry = (page: Page, entry: string) => {
  return Effect.promise(() => {
    return page.locator(`[data-item-id="${entry}"]`).click();
  });
};

/**
 * The frame an element holds, once the element is there: the shell draws it only after the page has loaded.
 */
const frameOf = Effect.fn('frameOf')(function* (within: Frame | Page, selector: string) {
  const handle = yield* Effect.promise(() => {
    return within.locator(selector).elementHandle();
  });

  const element = yield* Effect.fromNullishOr(handle);

  const frame = yield* Effect.promise(() => {
    return element.contentFrame();
  });

  return yield* Effect.fromNullishOr(frame);
});

/**
 * The frame the stories and the docs pages are drawn in.
 */
export const previewOf = (page: Page) => {
  return frameOf(page, '#storybook-preview-iframe');
};

/**
 * The frame a story has on a docs page, once it is there.
 */
export const storyFrameOf = (preview: Frame, story: string) => {
  return frameOf(preview, `#iframe--${story}`);
};

/**
 * The addresses the pages of a context ask for over HTTP, from now on: a page itself remembers only its last ones.
 */
export const askedBy = Effect.fn('askedBy')(function* (context: BrowserContext) {
  const asked = MutableRef.make<readonly string[]>([]);

  yield* Effect.sync(() => {
    context.on('request', (request) => {
      if (pipe(request.url(), String.startsWith('http'))) {
        MutableRef.set(asked, Array.append(MutableRef.get(asked), request.url()));
      }
    });
  });

  return asked;
});

/**
 * The addresses among those asked for that are not the served Storybook's.
 */
export const outsideOf = (asked: MutableRef.MutableRef<readonly string[]>, base: string) => {
  return Array.filter(MutableRef.get(asked), (address) => {
    return !pipe(address, String.startsWith(base));
  });
};

/**
 * How a reader's browser is set, where a case depends on it.
 */
type Reader = Pick<BrowserContextOptions, 'colorScheme' | 'viewport'>;

/**
 * The page at a path below the served Storybook, and the address all it loads has to start with.
 */
export const opened = Effect.fn('opened')(function* (path: string, reader: Reader = {}) {
  const { address } = yield* HttpServer.HttpServer;
  const base = `${HttpServer.formatAddress(address)}${FIXTURE_PATH}/`;
  const browser = yield* scopedBrowser;
  const context = yield* scopedContext(browser, reader);
  const asked = yield* askedBy(context);
  const page = yield* scopedPage(context, String.concat(base, path));

  return {
    asked,
    base,
    page,
  };
});
