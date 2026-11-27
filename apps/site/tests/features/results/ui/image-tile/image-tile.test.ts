// @vitest-environment happy-dom
import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlPlay, HtmlScene, ssr } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { Motion } from '@studio/ui/primitives/motion/motion.ts';
import { DateTime, Effect, Option, Schema } from 'effect';

import { cardImage, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { GroupCover } from '#src/features/results/ui/group-cover/group-cover.ts';
import { ImageTile } from '#src/features/results/ui/image-tile/image-tile.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

import styles from '#src/features/results/ui/image-tile/image-tile.module.css';

/**
 * A ready image with its own page.
 */
const READY = cardImage(imageCard('ready'));

/**
 * A ready image marked as a favorite.
 */
const FAVORITE: ViewerImage = {
  ...READY,
  favorite: {
    ...READY.favorite,
    favoritedAt: DateTime.makeUnsafe('2026-11-19'),
  },
};

/**
 * An image still generating, with no page of its own yet.
 */
const GENERATING: ViewerImage = {
  ...cardImage(
    imageCard('generating', {
      status: 'Generating',
    }),
  ),
  viewUrl: Option.none(),
};

/**
 * An image that did not finish.
 */
const FAILED = cardImage(
  imageCard('failed', {
    status: 'Failed',
  }),
);

/**
 * The images a test draws a tile of, by name.
 */
const IMAGES: Readonly<Record<'failed' | 'favorite' | 'generating' | 'ready', ViewerImage>> = {
  failed: FAILED,
  favorite: FAVORITE,
  generating: GENERATING,
  ready: READY,
};

/**
 * Which of {@link IMAGES} the tile shows.
 */
const TileHostProps = Schema.Struct({
  enter: Schema.Literals(['none', 'rise']),
  image: Schema.Literals(['failed', 'favorite', 'generating', 'ready']),
});

/**
 * The message the tile sends when it opens its image.
 */
const TileHostMessage = UiSchema.TaggedEnum({
  OpenedImage: {},
});

/**
 * A component that draws one tile and counts how often it opened its image.
 */
const TileHost = Html.component({
  message: TileHostMessage,
  model: Schema.Struct({
    opened: Schema.Finite,
  }),
  name: 'TileHost',
  props: TileHostProps,
}).make({
  init: () => {
    return {
      opened: 0,
    };
  },
  update: {
    OpenedImage: ($) => {
      return $.evolve({
        opened: (opened) => {
          return opened + 1;
        },
      });
    },
  },
  view: (h, model) => {
    return h.main.children(
      h.output.children(`Opened ${model.opened} times`),
      ImageTile(h, {
        enter: h.props.enter,
        image: IMAGES[h.props.image],
        index: 0,
        onOpen: TileHostMessage.OpenedImage(),
        priority: 'visible',
        sizes: '25vw',
      }),
    );
  },
});

/**
 * A component that draws the ready image's tile beside a group cover of the same image.
 */
const CoverAndTileHost = Html.component({
  message: TileHostMessage,
  model: Schema.Struct({}),
  name: 'CoverAndTileHost',
  props: Schema.Struct({}),
}).make({
  init: () => {
    return {};
  },
  update: {
    OpenedImage: ($) => {
      return $.model;
    },
  },
  view: (h) => {
    return h.main.children(
      GroupCover(h, {
        images: [Option.getOrThrow(READY.imageUrl)],
      }),
      ImageTile(h, {
        enter: 'none',
        image: READY,
        index: 0,
        onOpen: TileHostMessage.OpenedImage(),
        priority: 'visible',
        sizes: '25vw',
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

/**
 * The tile, whichever element it is.
 */
const TILE = Locator.attr('data-state');

/**
 * How often the host saw the tile open its image.
 */
const OPENED = Locator.tag('output');

layer(TestHost.layer())('Image tile', (it) => {
  it.effect('links to a ready image by its name, marked ready and named for view transitions, over its preview', () => {
    return Effect.gen(function* () {
      const tile = yield* renderedTile('ready');

      assert.deepStrictEqual(
        [tile?.tagName, tile?.getAttribute('href'), tile?.getAttribute('aria-label'), tile?.dataset.state, tile?.style.viewTransitionName, tile?.querySelector('img')?.getAttribute('src')],
        ['A', '/results/draft/ready', `Open ${READY.label}`, 'ready', 'image-draft-ready', '/image/draft/ready'],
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

  it.effect('opens a generating image without a page from a button, under the thinking aura', () => {
    return Effect.gen(function* () {
      const tile = yield* renderedTile('generating');

      assert.deepStrictEqual([tile?.tagName, tile?.getAttribute('type'), tile?.dataset.state, tile?.querySelector(`.${styles.stateText}`)?.textContent], ['BUTTON', 'button', 'generating', 'Generating']);
      assert.isNull(tile?.querySelector('img'));
    });
  });

  it.effect("says an image didn't finish", () => {
    return Effect.gen(function* () {
      const tile = yield* renderedTile('failed');

      assert.deepStrictEqual([tile?.dataset.state, tile?.querySelector(`.${styles.failed}`)?.textContent], ['failed', "Didn't finish"]);
    });
  });

  it.effect('opens the image in place on a plain click', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(TileHost, {
        enter: 'none',
        image: 'ready',
      });

      yield* play.click(TILE);
      yield* play.expect(OPENED).toHaveText('Opened 1 times');
    });
  });

  it.effect("leaves a modified click on a linked tile to the browser, so it opens the image's page as asked", () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(TileHost, {
        enter: 'none',
        image: 'ready',
      });

      yield* play.fire(TILE, 'click', {
        alt: false,
        button: 0,
        ctrl: false,
        meta: true,
        shift: false,
      });
      yield* play.expectIgnored();
      yield* play.expect(OPENED).toHaveText('Opened 0 times');
    });
  });

  it.effect('enters as asked and glides by its place in the grid', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(TileHost, {
        enter: 'rise',
        image: 'ready',
      });

      scene.expectMount(
        Motion.Animate({
          enter: 'rise',
          isLeaving: false,
          layout: '0',
        }),
      );
    });
  });

  it.effect('draws its preview beside a group cover of the same image in one view, each under a key of its own', () => {
    return Effect.gen(function* () {
      const { container } = yield* ssr(CoverAndTileHost, {});

      assert.strictEqual(container.querySelectorAll('img[src="/image/draft/ready"]').length, 2);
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
