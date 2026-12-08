// @vitest-environment happy-dom

import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { LookupTable } from '@microeinhundert/effect-kit';
import { Placeholder } from '@microeinhundert/studio-ui/shared/ui/placeholder/placeholder.ts';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { Array, Data, Effect, Option, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { ListingPage } from '#src/features/generations/model/listing-views.ts';
import type { ImageGridState } from '#src/features/results/ui/image-grid/image-grid-state.ts';
import { LibraryImages, LibraryImagesCount, type LibraryImagesProps, libraryImagesProps, libraryViewerImages } from '#src/features/results/ui/library-images/library-images.ts';
import type { LibraryQuery } from '#src/shared/model/library-query.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { groupCard, imageCard } from '#tests/helpers/listing-cards.ts';

/**
 * A page of two images made on different days, and a group whose members the library lists on their own.
 */
const TWO_IMAGES: ListingPage = {
  generations: [
    imageCard('newer', {
      created: '2026-11-19',
    }),
    groupCard('group'),
    imageCard('older', {
      status: 'Generating',
    }),
  ],
  nextCursor: Option.none(),
  previousCursor: Option.none(),
};

/**
 * A page that lists no image.
 */
const NO_IMAGES: ListingPage = {
  generations: [],
  nextCursor: Option.none(),
  previousCursor: Option.none(),
};

/**
 * The failure of a listing that never held a page.
 */
const UNLISTED: AsyncResult.AsyncResult<ListingPage, OperationError> = AsyncResult.fail(
  OperationError.make({
    message: 'Studio could not list the images',
  }),
);

/**
 * The constructors and matcher of {@link LibraryImagesProps}.
 */
const LIBRARY_IMAGES = Data.taggedEnum<LibraryImagesProps>();

/**
 * What the grid of a listing is told when its images enter nowhere and no viewer is open.
 */
const STILL: ImageGridState = {
  enter: 'none',
  opener: Option.none(),
  selection: Option.none(),
};

/**
 * The listing states a host draws, by name.
 */
const LISTINGS = LookupTable.make({
  empty: libraryImagesProps(AsyncResult.success(NO_IMAGES), {}, Option.none()),
  failed: libraryImagesProps(UNLISTED, {}, Option.none()),
  loaded: libraryImagesProps(AsyncResult.success(TWO_IMAGES), {}, Option.none()),
  loading: libraryImagesProps(AsyncResult.initial(true), {}, Option.none()),
  waiting: libraryImagesProps(
    AsyncResult.success(TWO_IMAGES, {
      waiting: true,
    }),
    {},
    Option.none(),
  ),
});

/**
 * What the host is told: the listing opened the image at a position, or asked to try again.
 */
const ListingHostMessage = UiSchema.TaggedEnum({
  ClickedRetry: {},
  OpenedImage: {
    index: Schema.Finite,
  },
});

/**
 * A component that draws the count and the listing a page header and its content draw for the listing state its props
 * name, and keeps the position it last opened.
 */
const ListingHost = Html.component({
  message: ListingHostMessage,
  model: Schema.Struct({
    opened: Schema.Finite,
  }),
  name: 'ListingHost',
  props: Schema.Struct({
    listing: Schema.Literals(['empty', 'failed', 'loaded', 'loading', 'waiting']),
  }),
}).make({
  init: () => {
    return {
      opened: -1,
    };
  },
  update: {
    ClickedRetry: ($) => {
      return $.model;
    },
    OpenedImage: ($, { index }) => {
      return $.evolve({
        opened: index,
      });
    },
  },
  view: (h, model) => {
    const props = LISTINGS.get(h.props.listing);

    return h.main.children(
      h.p.children(
        ...LibraryImagesCount(h, {
          props,
        }),
      ),
      h.output.children(`Opened image ${model.opened}`),
      ...LibraryImages(h, {
        onOpen: (index) => {
          return ListingHostMessage.OpenedImage({
            index,
          });
        },
        onRetry: ListingHostMessage.ClickedRetry(),
        props: {
          listing: props,
          state: STILL,
        },
      }),
    );
  },
});

/**
 * The host drawn on the server and hydrated for the named listing state.
 */
const renderedListing = Effect.fn('renderedListing')(function* (listing: typeof LISTINGS.keys.Type) {
  const { container } = yield* ssr(ListingHost, {
    listing,
  });

  return container;
});

layer(TestHost.layer())('Library images', (it) => {
  it('stands in a page of blank images while the listing loads', () => {
    const props = libraryImagesProps(AsyncResult.initial(true), {}, Option.none());

    assert.isTrue(LIBRARY_IMAGES.$is('Listed')(props) && Placeholder.isPlaceholder(props.shown));
  });

  it('gives the viewer the images of the page it lists, stand-ins while it loads and busy while it fetches one', () => {
    const viewed = Array.map([LISTINGS.get('loaded'), LISTINGS.get('loading'), LISTINGS.get('waiting'), LISTINGS.get('empty'), LISTINGS.get('failed')], (props) => {
      const { images, isPlaceholder, isWaiting } = libraryViewerImages(props);

      return [images.length, isPlaceholder, isWaiting];
    });

    assert.deepStrictEqual(viewed, [
      [2, false, false],
      [24, true, true],
      [2, false, true],
      [0, false, false],
      [0, false, false],
    ]);
  });

  it('shows the failure only while the listing never held a page', () => {
    assert.deepStrictEqual(
      libraryImagesProps(UNLISTED, {}, Option.none()),
      LIBRARY_IMAGES.Failed({
        message: 'Studio could not list the images',
      }),
    );
  });

  it('shows the empty state of its filter for a loaded page without images', () => {
    const query: LibraryQuery = {
      filter: 'favorites',
    };

    assert.deepStrictEqual(
      libraryImagesProps(AsyncResult.success(NO_IMAGES), query, Option.none()),
      LIBRARY_IMAGES.Empty({
        page: NO_IMAGES,
        query,
      }),
    );
  });

  it.effect('draws one tile per image of the page in a section per day, marked with its state, under the count', () => {
    return Effect.gen(function* () {
      const view = yield* renderedListing('loaded');

      assert.strictEqual(view.querySelector('main > p')?.textContent, '2 images');
      assert.strictEqual(view.querySelectorAll('section h2').length, 2);
      assert.deepStrictEqual(
        Array.map(Array.fromIterable(view.querySelectorAll<HTMLElement>('[data-state]')), (tile) => {
          return [tile.getAttribute('href'), tile.dataset.state];
        }),
        [
          ['/results/draft/newer', 'ready'],
          ['/results/draft/older', 'generating'],
        ],
      );
    });
  });

  it.effect('draws 24 inert stand-in tiles and a shimmering count while the listing loads', () => {
    return Effect.gen(function* () {
      const view = yield* renderedListing('loading');

      assert.strictEqual(view.querySelectorAll('[inert] button[data-state]').length, 24);
      assert.isNotNull(view.querySelector('main > p > [data-placeholder]'));
    });
  });

  it.effect('keeps the page it held busy but live, unannounced, while the query fetches it again or another, as after "Older"', () => {
    return Effect.gen(function* () {
      const waiting = yield* renderedListing('waiting');
      const loaded = yield* renderedListing('loaded');

      assert.strictEqual(waiting.querySelector('main > p')?.textContent, '2 images');
      assert.strictEqual(waiting.querySelectorAll('[aria-busy="true"] [data-state]').length, 2);
      assert.isNull(waiting.querySelector('[inert]'));
      assert.strictEqual(waiting.querySelector('[aria-busy="true"] output')?.textContent, '');
      assert.isNull(loaded.querySelector('[aria-busy], [inert]'));
    });
  });

  it.effect('passes every accessibility check, loading, loaded, waiting, empty and failed', () => {
    return Effect.gen(function* () {
      const loading = yield* renderedListing('loading');
      const loaded = yield* renderedListing('loaded');
      const waiting = yield* renderedListing('waiting');
      const empty = yield* renderedListing('empty');
      const failed = yield* renderedListing('failed');

      const violations = [...(yield* accessibilityViolations(loading)), ...(yield* accessibilityViolations(loaded)), ...(yield* accessibilityViolations(waiting)), ...(yield* accessibilityViolations(empty)), ...(yield* accessibilityViolations(failed))];

      assert.deepStrictEqual(violations, []);
    });
  });
});
