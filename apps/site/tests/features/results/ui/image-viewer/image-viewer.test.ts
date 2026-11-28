// @vitest-environment happy-dom
import { UiSchema } from '@effect/ui';
import { Dialog, DialogEvents } from '@effect/ui-kit';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlScene, ssr } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { TrackZoomGestures } from '@studio/ui/primitives/pan-zoom/zoom-gestures.ts';
import { Slides } from '@studio/ui/primitives/snap-strip/follow-slides.ts';
import { Array, Effect, Schema } from 'effect';

import { cardImage } from '#src/features/results/model/viewer-image.ts';
import { ImageViewer } from '#src/features/results/ui/image-viewer/image-viewer.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

/**
 * The one image the viewer under test shows.
 */
const IMAGES = Array.map(['first'], (requestId) => {
  return cardImage(imageCard(requestId));
});

/**
 * What the host is told: its viewer asked to close or showed another image.
 */
const ViewerHostMessage = UiSchema.TaggedEnum({
  RequestedCloseViewer: {},
  ShowedViewer: {
    index: Schema.Finite,
  },
});

/**
 * A component that draws the viewer of {@link IMAGES}, open while its Model says so, and closes it when asked.
 */
const ViewerHost = Html.component({
  message: ViewerHostMessage,
  model: Schema.Struct({
    isOpen: Schema.Boolean,
  }),
  name: 'ViewerHost',
  props: Schema.Struct({
    isOpen: Schema.Boolean,
  }),
}).make({
  init: ($) => {
    return $.props;
  },
  update: {
    RequestedCloseViewer: ($) => {
      return $.set({
        isOpen: false,
      });
    },
    ShowedViewer: ($) => {
      return $.model;
    },
  },
  view: (h, model) => {
    return h.main.children(
      h.output.children(model.isOpen ? 'Open' : 'Closed'),
      ImageViewer(h, {
        actions: () => {
          return [];
        },
        onClose: ViewerHostMessage.RequestedCloseViewer(),
        onShow: (index) => {
          return ViewerHostMessage.ShowedViewer({
            index,
          });
        },
        props: {
          images: IMAGES,
          isOpen: model.isOpen,
          isPlaceholder: false,
          isWaiting: false,
          shown: 0,
        },
      }),
    );
  },
});

/**
 * The viewer's dialog, named "Image viewer".
 */
const VIEWER = HtmlLocator.role('dialog', {
  name: 'Image viewer',
});

/**
 * The back button that leaves the viewer.
 */
const CLOSE = HtmlLocator.role('button', {
  name: 'Close viewer',
});

/**
 * The open viewer's scene, with the strip and the zoom of its one slide acknowledged.
 */
const openViewer = Effect.map(
  HtmlScene.make(ViewerHost, {
    isOpen: true,
  }),
  (scene) => {
    return scene
      .expectMount(
        Slides.FollowSlides({
          start: 0,
        }),
      )
      .expectMount(
        TrackZoomGestures({
          isShown: true,
        }),
      );
  },
);

layer(TestHost.layer())('Image viewer', (it) => {
  it.effect('opens as the dialog #viewer, named Image viewer, with its back button #viewer-close', () => {
    return Effect.gen(function* () {
      const scene = yield* openViewer;

      scene.expect(VIEWER).toHaveAttribute('id', 'viewer').expect(CLOSE).toHaveAttribute('id', 'viewer-close');
    });
  });

  it.effect('moves focus to its popup as it opens, as the dialog itself took it, so no control shows a focus ring', () => {
    return Effect.gen(function* () {
      const scene = yield* openViewer;

      scene.expect(Locator.inside(VIEWER, Locator.attr('tabindex', '-1'))).toHaveAttribute('autofocus', '');
    });
  });

  it.effect('asks its page to close when its dialog asks to close', () => {
    return Effect.gen(function* () {
      const scene = yield* openViewer;

      scene
        .childEmit(
          Dialog,
          DialogEvents.RequestedClose({
            reason: 'close-press',
          }),
        )
        .expect(Locator.tag('output'))
        .toHaveText('Closed');
    });
  });

  it.effect('draws nothing while it is closed', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(ViewerHost, {
        isOpen: false,
      });

      scene.expect(VIEWER).toBeAbsent();
    });
  });

  it.effect('passes every accessibility check while closed, leaving the page as it is', () => {
    return Effect.gen(function* () {
      const { container } = yield* ssr(ViewerHost, {
        isOpen: false,
      });

      const violations = yield* accessibilityViolations(container);

      assert.deepStrictEqual(violations, []);
    });
  });
});
