// @vitest-environment happy-dom
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { layer } from '@effect/vitest';
import { TrackZoomGestures } from '@studio/ui/primitives/pan-zoom/zoom-gestures.ts';
import { Slides } from '@studio/ui/primitives/snap-strip/follow-slides.ts';
import { Effect } from 'effect';

import { cardImage } from '#src/features/results/model/viewer-image.ts';
import { LibraryViewerImagesNoDeps } from '#src/features/results/ui/library-viewer/library-viewer-images.ts';
import { VIEWING_FIRST } from '#tests/helpers/library-viewer-images-props.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

/**
 * The image viewer's dialog.
 */
const VIEWER = HtmlLocator.role('dialog', {
  name: 'Image viewer',
});

/**
 * The button of the given name.
 */
const button = (name: string) => {
  return HtmlLocator.role('button', {
    name,
  });
};

/**
 * The zoom of a viewer slide, on screen or off it.
 */
const zoom = (isShown: boolean) => {
  return TrackZoomGestures({
    isShown,
  });
};

layer(TestHost.layer())('Library viewer images scene', (it) => {
  it.effect('open at the image shown, with its star, its Details sheet and its Delete button', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(LibraryViewerImagesNoDeps, VIEWING_FIRST);

      scene
        .expectMount(
          Slides.FollowSlides({
            start: 1,
          }),
        )
        .expectMount(zoom(false))
        .expectMount(zoom(true))
        .expect(VIEWER)
        .toExist()
        .expect(Locator.attr('id', 'slide-draft-first'))
        .toHaveAttribute('aria-label', `${cardImage(imageCard('first')).label}, 2 of 2`)
        .expect(button('Add to favorites'))
        .toExist()
        .expect(button('Details'))
        .toExist()
        .expect(button('Delete'))
        .toExist();
    });
  });
});
