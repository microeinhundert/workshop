// @vitest-environment happy-dom

import { Drawer, DrawerEvents } from '@effect/ui-kit';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { InertPage } from '@microeinhundert/studio-ui/shared/ui/modal/inert-page.ts';
import { TrackZoomGestures } from '@microeinhundert/studio-ui/shared/ui/pan-zoom/zoom-gestures.ts';
import { Slides } from '@microeinhundert/studio-ui/shared/ui/snap-strip/follow-slides.ts';
import { Effect } from 'effect';

import { cardImage } from '#src/features/results/model/viewer-image.ts';
import { LibraryViewerImagesEvents } from '#src/features/results/ui/library-viewer-images/library-viewer-images-messages.ts';
import { LibraryViewerImagesNoDeps } from '#src/features/results/ui/library-viewer-images/library-viewer-images.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { VIEWING_FIRST } from '#tests/helpers/library-viewer-images-props.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

/**
 * The props of a page's stage at its one image, which a moderation refused.
 */
const FAILED_FIRST = {
  ...VIEWING_FIRST,
  back: StudioRoute.print(StudioRoute.Library()),
  images: [
    cardImage(
      imageCard('first', {
        error: 'BFL moderation flagged: violence',
        status: 'Content Moderated',
      }),
    ),
  ],
  shown: 0,
};

/**
 * The image viewer's dialog.
 */
const VIEWER = HtmlLocator.role('dialog', {
  name: 'Image viewer',
});

/**
 * The link that leads back from the page's stage.
 */
const BACK = HtmlLocator.role('link', {
  name: 'Back',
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

describe('Library viewer images scene', () => {
  it.effect('open at the image shown, with its star, its Details sheet and its Delete button', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(LibraryViewerImagesNoDeps, VIEWING_FIRST);

      scene
        .expectMount(
          InertPage({
            open: true,
          }),
        )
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
        .toHaveAttribute('aria-label', 'Image from Nov 18, 2026, 12:00 AM UTC, 2 of 2')
        .expect(button('Favorite'))
        .toExist()
        .expect(button('Details'))
        .toExist()
        .expect(button('Delete'))
        .toExist();
    });
  });

  it.effect('ask to close the viewer with one Escape, which the open details sheet hears first', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(LibraryViewerImagesNoDeps, VIEWING_FIRST);

      scene
        .expectMount(
          InertPage({
            open: true,
          }),
        )
        .expectMount(
          Slides.FollowSlides({
            start: 1,
          }),
        )
        .expectMount(zoom(false))
        .expectMount(zoom(true))
        .childEmit(
          Drawer,
          DrawerEvents.RequestedClose({
            reason: 'escape-key',
          }),
        )
        .emitted(LibraryViewerImagesEvents.RequestedClose());
    });
  });

  it.effect('draw the stage of a page at its one image, led by the way back, without a dialog', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(LibraryViewerImagesNoDeps, {
        ...VIEWING_FIRST,
        back: StudioRoute.print(StudioRoute.Library()),
        images: [cardImage(imageCard('first'))],
        shown: 0,
      });

      scene
        .expectMount(
          Slides.FollowSlides({
            start: 0,
          }),
        )
        .expectMount(zoom(true))
        .expect(BACK)
        .toHaveAttribute('href', '/library')
        .expect(VIEWER)
        .toBeAbsent();
    });
  });

  it.effect('offer the original of a finished image to download from the action pill', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(LibraryViewerImagesNoDeps, VIEWING_FIRST);

      scene
        .expectMount(
          InertPage({
            open: true,
          }),
        )
        .expectMount(
          Slides.FollowSlides({
            start: 1,
          }),
        )
        .expectMount(zoom(false))
        .expectMount(zoom(true))
        .expect(
          HtmlLocator.role('link', {
            name: 'Download',
          }),
        )
        .toHaveAttribute('href', '/download/draft/first')
        .expect(
          HtmlLocator.role('link', {
            name: 'Download',
          }),
        )
        .toHaveAttribute('download', '');
    });
  });

  it.effect('tell why a failed image did not finish and ask before trying it again, which submits one paid image', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(LibraryViewerImagesNoDeps, FAILED_FIRST);

      scene
        .expectMount(
          Slides.FollowSlides({
            start: 0,
          }),
        )
        .expect(Locator.text('The image service’s moderation flagged: violence. Change the prompt or the reference images, then try again.'))
        .toExist()
        .click(Locator.attr('id', 'retry'))
        .expectMount(
          InertPage({
            open: true,
          }),
        )
        .expect(
          HtmlLocator.role('alertdialog', {
            name: 'Repeat this image?',
          }),
        )
        .toExist()
        .expect(Locator.attr('id', 'repeat-confirm'))
        .toHaveText('Submit 1 paid image')
        .click(Locator.attr('id', 'repeat-confirm'))
        .emitted(
          LibraryViewerImagesEvents.RequestedRepeat({
            generation: generationRef('draft', 'first'),
          }),
        );
    });
  });

  it.effect('submit nothing when the repeat of a failed image is cancelled', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(LibraryViewerImagesNoDeps, FAILED_FIRST);

      scene
        .expectMount(
          Slides.FollowSlides({
            start: 0,
          }),
        )
        .click(Locator.attr('id', 'retry'))
        .expectMount(
          InertPage({
            open: true,
          }),
        )
        .click(Locator.attr('id', 'repeat-cancel'))
        .expectNone();
    });
  });

  it.effect('answer the arrow keys and the Delete key of the open viewer', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(LibraryViewerImagesNoDeps, VIEWING_FIRST);

      scene
        .expectMount(
          InertPage({
            open: true,
          }),
        )
        .expectMount(
          Slides.FollowSlides({
            start: 1,
          }),
        )
        .expectMount(zoom(false))
        .expectMount(zoom(true))
        .fireDocument('keydown', {
          key: 'ArrowLeft',
        })
        .emitted(
          LibraryViewerImagesEvents.Showed({
            index: 0,
          }),
        )
        .fireDocument('keydown', {
          key: 'Delete',
        })
        .emitted(
          LibraryViewerImagesEvents.RequestedDelete({
            generation: generationRef('draft', 'first'),
          }),
        );
    });
  });
});
