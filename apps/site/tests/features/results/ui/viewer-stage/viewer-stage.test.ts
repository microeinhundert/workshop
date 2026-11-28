// @vitest-environment happy-dom
import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlScene, ssr } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { TrackZoomGestures } from '@studio/ui/primitives/pan-zoom/zoom-gestures.ts';
import { Slides } from '@studio/ui/primitives/snap-strip/follow-slides.ts';
import { Array, Effect, Schema } from 'effect';

import { cardImage } from '#src/features/results/model/viewer-image.ts';
import { ViewerStage } from '#src/features/results/ui/viewer-stage/viewer-stage.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

/**
 * The two images the stage under test shows: one on screen and one beside it, so each slide's zoom mount is told
 * apart by whether it is on screen.
 */
const IMAGES = Array.map(['first', 'second'], (requestId) => {
  return cardImage(imageCard(requestId));
});

/**
 * What the host is told: its strip brought another image into view.
 */
const StageHostMessage = UiSchema.TaggedEnum({
  ShowedViewerStage: {
    index: Schema.Finite,
  },
});

/**
 * Whether the stage's images are stand-ins, and whether they are fetched again.
 */
const StageHostProps = Schema.Struct({
  isPlaceholder: Schema.Boolean,
  isWaiting: Schema.Boolean,
});

/**
 * A component that draws the stage of {@link IMAGES} opened at the second, with a close button and an actions slot
 * that names the image on screen, and keeps the image its strip reports.
 */
const StageHost = Html.component({
  message: StageHostMessage,
  model: Schema.Struct({
    shown: Schema.Finite,
  }),
  name: 'StageHost',
  props: StageHostProps,
}).make({
  init: () => {
    return {
      shown: 1,
    };
  },
  update: {
    ShowedViewerStage: ($, { index }) => {
      return $.set({
        shown: index,
      });
    },
  },
  view: (h, model) => {
    return h.main.children(
      ViewerStage(h, {
        actions: (image) => {
          return [h.p.attr('id', 'actions').children(`Actions of ${image.label}`)];
        },
        close: h.button.attr('type', 'button').children('Close viewer'),
        onShow: (index) => {
          return StageHostMessage.ShowedViewerStage({
            index,
          });
        },
        props: {
          ...h.props,
          images: IMAGES,
          shown: model.shown,
        },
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

/**
 * Acknowledges the zoom of every slide of the stage's scene, which follows only the slide at `shown` on screen.
 */
const zoomsAt = (scene: HtmlScene.Steps<typeof StageHost>, shown: number) => {
  return Array.reduce(IMAGES, scene, (acknowledged, _image, index) => {
    return acknowledged.expectMount(
      TrackZoomGestures({
        isShown: index === shown,
      }),
    );
  });
};

/**
 * The slot that names the image on screen.
 */
const ACTIONS = Locator.attr('id', 'actions');

/**
 * The props of a stage whose images are loaded.
 */
const LOADED = {
  isPlaceholder: false,
  isWaiting: false,
};

layer(TestHost.layer())('Viewer stage', (it) => {
  it.effect('opens its strip at the image shown and follows the image it is moved to, with its arrows and actions', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(StageHost, LOADED);

      zoomsAt(
        scene.expectMount(
          Slides.FollowSlides({
            start: 1,
          }),
        ),
        1,
      )
        .expect(ACTIONS)
        .toHaveText(`Actions of ${IMAGES[1]?.label}`)
        .expect(arrow('Next image'))
        .toBeAbsent()
        .expect(arrow('Previous image'))
        .toHaveAttribute('href', '#slide-draft-first')
        .mounted(Slides.FollowSlides, 0);

      zoomsAt(scene, 0).expect(ACTIONS).toHaveText(`Actions of ${IMAGES[0]?.label}`).expect(arrow('Previous image')).toBeAbsent().expect(arrow('Next image')).toHaveAttribute('href', '#slide-draft-second');
    });
  });

  it.effect('marks its images busy while they load or are fetched again, inert only while they are stand-ins, and keeps its close button live', () => {
    return Effect.gen(function* () {
      const stages = yield* Effect.forEach(
        [
          {
            isPlaceholder: true,
            isWaiting: true,
          },
          {
            isPlaceholder: false,
            isWaiting: true,
          },
          LOADED,
        ],
        (props) => {
          return Effect.map(ssr(StageHost, props), ({ container }) => {
            return [container.querySelector('[aria-busy]')?.getAttribute('aria-busy'), container.querySelector('[aria-busy] [inert]') !== null, container.querySelector('button')?.closest('[inert]')];
          });
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(stages, [
        ['true', true, null],
        ['true', false, null],
        [undefined, false, null],
      ]);
    });
  });

  it.effect('passes every accessibility check, loading and loaded', () => {
    return Effect.gen(function* () {
      const loading = yield* ssr(StageHost, {
        isPlaceholder: true,
        isWaiting: true,
      });

      const loaded = yield* ssr(StageHost, LOADED);

      const violations = [...(yield* accessibilityViolations(loading.container)), ...(yield* accessibilityViolations(loaded.container))];

      assert.deepStrictEqual(violations, []);
    });
  });
});
