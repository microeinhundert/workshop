import { UiSchema } from '@effect/ui';
import { BrowserHost, Html } from '@effect/ui/html';
import { assert, describe, it } from '@effect/vitest';
import { settled } from '@studio/test-kit/component-views.ts';
import { Array, Duration, Effect, Option, pipe, Schema } from 'effect';
import { userEvent } from 'vite-plus/test/browser';

import { type SlideId, SlideIdSchema, SnapStrip, SnapStripSlide } from '#src/primitives/snap-strip/snap-strip.ts';

/**
 * The seasons the album under test shows, one slide each.
 */
const SEASONS: readonly SlideId[] = pipe(
  ['spring', 'summer', 'autumn'],
  Array.map((season) => {
    return SlideIdSchema.make(season);
  }),
);

/**
 * What the album under test hears: its strip brought another slide into view.
 */
const AlbumMessage = UiSchema.TaggedEnum({
  Showed: {
    index: Schema.Finite,
  },
});

/**
 * An album that opens its seasons at the first and keeps the slide its strip reports.
 */
const Album = Html.component({
  message: AlbumMessage,
  model: Schema.Finite,
  name: 'Album',
}).make({
  init: () => {
    return 0;
  },
  update: {
    Showed: ($, { index }) => {
      return $.set(index);
    },
  },
  view: (h, shown) => {
    return SnapStrip(h, {
      onShow: (index) => {
        return AlbumMessage.Showed({
          index,
        });
      },
      props: {
        label: 'Seasons',
        nextLabel: 'Next season',
        previousLabel: 'Previous season',
        shown,
        slides: SEASONS,
        start: 0,
      },
      view: Array.map(SEASONS, (id, index) => {
        return SnapStripSlide(h, {
          props: {
            id,
            label: `${id}, ${index + 1} of ${SEASONS.length}`,
          },
        }).children(h.p.children(id));
      }),
    });
  },
});

/**
 * Mounts the album in a 400 by 300 box of the document for as long as the scope lives, and gives its strip.
 */
const mountAlbum = Effect.gen(function* () {
  const container = yield* Effect.acquireRelease(
    Effect.sync(() => {
      const element = document.createElement('div');

      element.setAttribute('style', 'position: relative; width: 400px; height: 300px;');
      document.body.append(element);

      return element;
    }),
    (element) => {
      return Effect.sync(() => {
        element.remove();
      });
    },
  );

  yield* BrowserHost.mountEffect(Album, {}, container);
  yield* settled(() => {
    return container.querySelector('[aria-roledescription="carousel"]') !== null;
  });
  // The mount's listeners attach on its own fiber once the element is drawn, which nothing on the page shows, so the
  // test gives them this long.
  yield* Effect.sleep(Duration.millis(100));

  return {
    container,
    strip: Option.getOrThrow(Option.fromNullOr(container.querySelector<HTMLElement>('[aria-roledescription="carousel"]'))),
  };
});

/**
 * Waits for the strip's smooth scroll to come to rest at `left`.
 */
const restAt = (strip: HTMLElement, left: number) => {
  return settled(() => {
    return strip.scrollLeft === left;
  });
};

describe('FollowSlides in the browser', () => {
  it.live('scrolls to the next slide for an arrow press without following its link', () => {
    return Effect.gen(function* () {
      const before = {
        address: globalThis.location.href,
        entries: globalThis.history.length,
      };

      const { container, strip } = yield* mountAlbum;
      const next = Option.getOrThrow(Option.fromNullOr(container.querySelector<HTMLElement>('[aria-label="Next season"]')));

      // A screen without hover hides the arrows, so the press is the arrow's own activation, which follows its link unless
      // a listener cancels it.
      next.click();
      yield* restAt(strip, 400);

      assert.deepStrictEqual(
        {
          address: globalThis.location.href,
          entries: globalThis.history.length,
          left: strip.scrollLeft,
        },
        {
          ...before,
          left: 400,
        },
      );
    }).pipe(Effect.scoped);
  });

  it.live('moves the strip exactly one slide for an arrow key', () => {
    return Effect.gen(function* () {
      const { strip } = yield* mountAlbum;

      strip.focus();
      yield* Effect.promise(() => {
        return userEvent.keyboard('{ArrowRight}');
      });
      yield* restAt(strip, 400);

      assert.strictEqual(strip.scrollLeft, 400);
    }).pipe(Effect.scoped);
  });
});
