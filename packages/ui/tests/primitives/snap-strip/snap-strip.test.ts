// @vitest-environment happy-dom
import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlScene, ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { Array, Effect, pipe, Schema } from 'effect';

import { Slides } from '#src/primitives/snap-strip/follow-slides.ts';
import { STEP_ATTRIBUTE } from '#src/primitives/snap-strip/slide-steps.ts';
import { type SlideId, SlideIdSchema, SnapStrip, SnapStripSlide } from '#src/primitives/snap-strip/snap-strip.ts';
import { reducedMotionCss } from '#tests/helpers/reduced-motion.ts';

import styles from '#src/primitives/snap-strip/snap-strip.module.css';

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
 * The carousel of `SEASONS`, opened at `start` and showing `shown`.
 */
const SeasonStrip = (h: Html.H<typeof AlbumMessage.Type>, place: { readonly shown: number; readonly start: number }) => {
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
      shown: place.shown,
      slides: SEASONS,
      start: place.start,
    },
    view: pipe(
      SEASONS,
      Array.map((id, index) => {
        return SnapStripSlide(h, {
          props: {
            id,
            label: `${id}, ${index + 1} of ${SEASONS.length}`,
          },
        }).children(h.p.children(id));
      }),
    ),
  });
};

/**
 * An album that opens its seasons at the second and keeps the slide its strip reports.
 */
const Album = Html.component({
  message: AlbumMessage,
  model: Schema.Struct({
    shown: Schema.Finite,
  }),
  name: 'Album',
}).make({
  init: () => {
    return {
      shown: 1,
    };
  },
  update: {
    Showed: ($, { index }) => {
      return $.set({
        shown: index,
      });
    },
  },
  view: (h, model) => {
    return h.main.children(
      SeasonStrip(h, {
        shown: model.shown,
        start: 1,
      }),
    );
  },
});

/**
 * The arrow named `name`, a link.
 */
const arrow = (name: string) => {
  return HtmlLocator.role('link', {
    name,
  });
};

layer(TestHost.layer())('SnapStrip', (it) => {
  it.effect('opens the strip at its start and moves the arrows with each slide it reports', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Album, {});

      scene
        .expectMount(
          Slides.FollowSlides({
            start: 1,
          }),
        )
        .expect(arrow('Previous season'))
        .toHaveAttribute('href', '#spring')
        .expect(arrow('Next season'))
        .toHaveAttribute('href', '#autumn')
        .mounted(Slides.FollowSlides, 2)
        .expect(arrow('Next season'))
        .toBeAbsent()
        .expect(arrow('Previous season'))
        .toHaveAttribute('href', '#summer')
        .mounted(Slides.FollowSlides, 0)
        .expect(arrow('Previous season'))
        .toBeAbsent()
        .expect(arrow('Next season'))
        .toHaveAttribute('href', '#summer');
    });
  });

  it.effect('names the carousel and each slide, marks the arrows with their step and passes every accessibility check', () => {
    return Effect.gen(function* () {
      const { container: view } = yield* ssr(Album, {});

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
      assert.strictEqual(view.querySelector('[aria-roledescription="carousel"]')?.getAttribute('aria-label'), 'Seasons');
      assert.strictEqual(view.querySelector('#summer')?.getAttribute('aria-label'), 'summer, 2 of 3');
      assert.deepStrictEqual(
        pipe(
          Array.fromIterable(view.querySelectorAll(`[${STEP_ATTRIBUTE}]`)),
          Array.map((link) => {
            return link.getAttribute(STEP_ATTRIBUTE);
          }),
        ),
        ['-1', '1'],
      );
      assert.include(reducedMotionCss(), `.${styles.strip} { scroll-behavior: auto; }`);
    });
  });
});
