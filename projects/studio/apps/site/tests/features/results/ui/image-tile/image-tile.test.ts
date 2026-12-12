// @vitest-environment happy-dom

import { Html } from '@effect/ui/html';
import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/views';
import { Effect, Function, Option, Schema } from 'effect';

import { GroupCover } from '#src/features/results/ui/group-cover/group-cover.ts';
import { ImageTile } from '#src/features/results/ui/image-tile/image-tile.ts';
import { FAILED, GENERATING, READY, TileHost, TileHostMessage, type TileHostProps } from '#tests/helpers/image-tile-fixtures.ts';

import styles from '#src/features/results/ui/image-tile/image-tile.module.css';

/**
 * A component that draws the ready image's tile beside a group cover of the same image.
 */
const CoverAndTileHost = Html.component({
  message: TileHostMessage,
  model: Schema.Struct({}),
  name: 'CoverAndTileHost',
  props: Schema.Struct({}),
}).make({
  init: Function.constant({}),
  update: {
    OpenedImage: ($) => {
      return $.model;
    },
  },
  view: (h) => {
    return h.main.children(
      GroupCover(h, {
        props: {
          images: [Option.getOrThrow(READY.imageUrl)],
        },
      }),
      ImageTile(h, {
        onOpen: TileHostMessage.OpenedImage(),
        props: {
          enter: 'none',
          image: READY,
          index: 0,
          priority: 'visible',
          returnsFocus: false,
          selected: Option.none(),
          sizes: '25vw',
        },
      }),
    );
  },
});

/**
 * Renders the tile of the named image on the server and hydrates it; succeeds with the tile.
 */
const renderedTile = Effect.fn('renderedTile')(function* (image: (typeof TileHostProps.Type)['image']) {
  const { container } = yield* ssr(TileHost, {
    enter: 'none',
    image,
  });

  return container.querySelector<HTMLElement>(`.${styles.tile}`);
});

layer(TestHost.layer())('Image tile', (it) => {
  it.effect('links to a ready image by its name, marked ready and named for view transitions, over its preview', () => {
    return Effect.gen(function* () {
      const tile = yield* renderedTile('ready');

      assert.deepStrictEqual(
        [tile?.tagName, tile?.getAttribute('href'), tile?.getAttribute('aria-label'), tile?.dataset.state, tile?.style.viewTransitionName, tile?.querySelector('img')?.getAttribute('src')],
        ['A', '/results/draft/ready', `Open ${READY.label}, image 1`, 'ready', 'image-draft-ready', '/image/draft/ready'],
      );
      assert.isNull(tile?.querySelector(`.${styles.star}`));
    });
  });

  it.effect('stars a favorite', () => {
    return Effect.gen(function* () {
      const tile = yield* renderedTile('favorite');

      assert.isNotNull(tile?.querySelector(`.${styles.star} svg`));
    });
  });

  it.effect('opens a generating image without a page from a button named for what it shows, under the thinking aura', () => {
    return Effect.gen(function* () {
      const tile = yield* renderedTile('generating');

      assert.deepStrictEqual(
        [tile?.tagName, tile?.getAttribute('type'), tile?.getAttribute('aria-label'), tile?.dataset.state, tile?.querySelector(`.${styles.stateText}`)?.textContent],
        ['BUTTON', 'button', `Open ${GENERATING.label}, image 1, Generating`, 'generating', 'Generating'],
      );
      assert.isNull(tile?.querySelector('img'));
    });
  });

  it.effect("says an image didn't finish, in its name too", () => {
    return Effect.gen(function* () {
      const tile = yield* renderedTile('failed');

      assert.deepStrictEqual([tile?.getAttribute('aria-label'), tile?.dataset.state, tile?.querySelector(`.${styles.failed}`)?.textContent], [`Open ${FAILED.label}, image 1, Didn't finish`, 'failed', "Didn't finish"]);
    });
  });

  it.effect('draws its preview and its blurred backdrop beside those of a group cover of the same image in one view, each under a key of its own', () => {
    return Effect.gen(function* () {
      const { container } = yield* ssr(CoverAndTileHost, {});

      assert.strictEqual(container.querySelectorAll('img[src="/image/draft/ready"]').length, 4);
    });
  });

  it.effect('passes every accessibility check, as a link and as a button', () => {
    return Effect.gen(function* () {
      const link = yield* renderedTile('favorite');
      const button = yield* renderedTile('generating');

      const violations = [...(yield* accessibilityViolations(link ?? document.body)), ...(yield* accessibilityViolations(button ?? document.body))];

      assert.deepStrictEqual(violations, []);
    });
  });
});
