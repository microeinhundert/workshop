// @vitest-environment happy-dom
import { Html } from '@effect/ui/html';
import { HtmlScene, ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { TrackZoomGestures } from '@studio/ui/primitives/pan-zoom/zoom-gestures.ts';
import { Array, Effect, Schema } from 'effect';

import { cardImage, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { ViewerSlide } from '#src/features/results/ui/viewer-slide/viewer-slide.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

import styles from '#src/features/results/ui/viewer-slide/viewer-slide.module.css';

/**
 * The images a test draws a slide of, by name: a ready one, one still generating and one that did not finish.
 */
const IMAGES: Readonly<Record<'failed' | 'generating' | 'ready', ViewerImage>> = {
  failed: cardImage(
    imageCard('failed', {
      status: 'Failed',
    }),
  ),
  generating: cardImage(
    imageCard('generating', {
      status: 'Generating',
    }),
  ),
  ready: cardImage(
    imageCard('ready', {
      created: '2026-11-19',
    }),
  ),
};

/**
 * Which of {@link IMAGES} the slide shows, whether as a stand-in, and whether it is on screen.
 */
const SlideHostProps = Schema.Struct({
  image: Schema.Literals(['failed', 'generating', 'ready']),
  isPlaceholder: Schema.Boolean,
  isShown: Schema.Boolean,
});

/**
 * A component that draws one slide, the second of three.
 */
const SlideHost = Html.component({
  message: Schema.Never,
  model: SlideHostProps,
  name: 'SlideHost',
  props: SlideHostProps,
}).make({
  init: ($) => {
    return $.props;
  },
  update: ($) => {
    return $.model;
  },
  view: (h, model) => {
    return h.main.children(
      ViewerSlide(h, {
        image: IMAGES[model.image],
        isPlaceholder: model.isPlaceholder,
        isShown: model.isShown,
        position: '2 of 3',
        priority: 'visible',
      }),
    );
  },
});

/**
 * Renders the slide on the server and hydrates it; succeeds with the slide, and fails when it drew none.
 */
const renderedSlide = Effect.fn('renderedSlide')(function* (props: typeof SlideHostProps.Type) {
  const { container } = yield* ssr(SlideHost, props);

  return yield* Effect.fromNullishOr(container.querySelector<HTMLElement>(`.${styles.slide}`));
});

layer(TestHost.layer())('Viewer slide', (it) => {
  it.effect('names the slide by its image and position and shows the picture over its blurred copy, titled by its day', () => {
    return Effect.gen(function* () {
      const slide = yield* renderedSlide({
        image: 'ready',
        isPlaceholder: false,
        isShown: true,
      });

      assert.deepStrictEqual(
        [
          slide.id,
          slide.getAttribute('aria-label'),
          slide.querySelector(`.${styles.picture}`)?.getAttribute('alt'),
          slide.querySelector(`.${styles.backdrop}`)?.getAttribute('aria-hidden'),
          slide.querySelector(`.${styles.title}`)?.textContent,
          slide.querySelector(`.${styles.position}`)?.textContent,
        ],
        ['slide-draft-ready', `${IMAGES.ready.label}, 2 of 3`, IMAGES.ready.label, 'true', 'Nov 19, 2026', '2 of 3'],
      );
    });
  });

  it.effect('zooms and pans its picture while it is on screen and draws it as it is again once it leaves', () => {
    return Effect.gen(function* () {
      const shown = yield* HtmlScene.make(SlideHost, {
        image: 'ready',
        isPlaceholder: false,
        isShown: true,
      });

      const away = yield* HtmlScene.make(SlideHost, {
        image: 'ready',
        isPlaceholder: false,
        isShown: false,
      });

      shown.expectMount(
        TrackZoomGestures({
          isShown: true,
        }),
      );
      away.expectMount(
        TrackZoomGestures({
          isShown: false,
        }),
      );
    });
  });

  it.effect('says an image is still generating, and one that did not finish, without a picture', () => {
    return Effect.gen(function* () {
      const generating = yield* renderedSlide({
        image: 'generating',
        isPlaceholder: false,
        isShown: true,
      });

      const failed = yield* renderedSlide({
        image: 'failed',
        isPlaceholder: false,
        isShown: true,
      });

      assert.deepStrictEqual(
        [generating.querySelector(`.${styles.placeholder} p`)?.textContent, failed.querySelector(`.${styles.placeholder} p`)?.textContent, generating.querySelector('img'), failed.querySelector('img')],
        ['Generating', "This image didn't finish", null, null],
      );
    });
  });

  it.effect('stands in with a blank slide and a shimmering title while the images load', () => {
    return Effect.gen(function* () {
      const slide = yield* renderedSlide({
        image: 'generating',
        isPlaceholder: true,
        isShown: true,
      });

      assert.deepStrictEqual([slide.querySelector(`.${styles.placeholder}`), slide.querySelector(`.${styles.title} [data-placeholder]`) === null], [null, false]);
    });
  });

  it.effect('passes every accessibility check, loaded, generating, failed and standing in', () => {
    return Effect.gen(function* () {
      const states: readonly (typeof SlideHostProps.Type)[] = [
        {
          image: 'ready',
          isPlaceholder: false,
          isShown: true,
        },
        {
          image: 'generating',
          isPlaceholder: false,
          isShown: true,
        },
        {
          image: 'failed',
          isPlaceholder: false,
          isShown: true,
        },
        {
          image: 'generating',
          isPlaceholder: true,
          isShown: true,
        },
      ];

      const violations = yield* Effect.forEach(
        states,
        (props) => {
          return Effect.flatMap(ssr(SlideHost, props), ({ container }) => {
            return accessibilityViolations(container);
          });
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(Array.flatten(violations), []);
    });
  });
});
