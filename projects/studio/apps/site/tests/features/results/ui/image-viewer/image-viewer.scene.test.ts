// @vitest-environment happy-dom

import { Dialog, DialogEvents } from '@effect/ui-kit';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { InertPage } from '@microeinhundert/studio-ui/shared/ui/modal/inert-page.ts';
import { TrackZoomGestures } from '@microeinhundert/studio-ui/shared/ui/pan-zoom/zoom-gestures.ts';
import { Slides } from '@microeinhundert/studio-ui/shared/ui/snap-strip/follow-slides.ts';
import { Effect } from 'effect';

import { ViewerHost } from '#tests/helpers/image-viewer-fixtures.ts';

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
 * The open viewer's scene, with its inert page and the strip and the zoom of its one slide acknowledged.
 */
const openViewer = Effect.map(
  HtmlScene.make(ViewerHost, {
    initialIsOpen: true,
  }),
  (scene) => {
    return scene
      .expectMount(
        InertPage({
          open: true,
        }),
      )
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

describe('Image viewer scene', () => {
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

  it.effect('tells its page once the close of its dialog has played out, not as its dialog settles open', () => {
    return Effect.gen(function* () {
      const scene = yield* openViewer;

      scene
        .childEmit(
          Dialog,
          DialogEvents.Settled({
            open: true,
          }),
        )
        .expect(Locator.tag('p'))
        .toHaveText('')
        .childEmit(
          Dialog,
          DialogEvents.Settled({
            open: false,
          }),
        )
        .expect(Locator.tag('p'))
        .toHaveText('Close played out');
    });
  });

  it.effect('draws nothing while it is closed', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(ViewerHost, {
        initialIsOpen: false,
      });

      scene.expect(VIEWER).toBeAbsent();
    });
  });
});
