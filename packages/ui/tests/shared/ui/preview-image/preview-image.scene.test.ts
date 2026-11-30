// @vitest-environment happy-dom

import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { Motion } from '#src/shared/ui/motion/motion.ts';
import { PreviewImageMessage } from '#src/shared/ui/preview-image/preview-image-messages.ts';
import { PreviewImage, SettleCompleteImage, WaitBeforeRetry } from '#src/shared/ui/preview-image/preview-image.ts';
import { summer } from '#tests/helpers/preview-image-fixtures.ts';
import { expectSharedMounts } from '#tests/helpers/shared-mounts.ts';

/**
 * The preview's image.
 */
const IMAGE = HtmlLocator.role('img', {
  name: 'Summer',
});

/**
 * The fade a preview tried again or its fallback enters with.
 */
const FADE_IN = Motion.Animate({
  enter: 'fade',
  isLeaving: false,
  layout: '',
});

/**
 * The mount that reports an image that was complete as it mounted.
 */
const SETTLE = SettleCompleteImage();

/**
 * Fails the preview's image to load, then lets the pause before it is tried again run out, `times` times.
 */
const failAndRetry = (scene: HtmlScene.Steps<typeof PreviewImage>, times: number) => {
  return Array.reduce(Array.range(1, times), expectSharedMounts(scene), (steps) => {
    return steps.fire(IMAGE, 'error').expect(IMAGE).toBeAbsent().resolve(WaitBeforeRetry, PreviewImageMessage.CompletedWaitBeforeRetry()).expectMount(FADE_IN).expect(IMAGE).toExist();
  });
};

describe('PreviewImage scene', () => {
  it.effect('draws the image with its renderings, deferred until it comes near the screen', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(PreviewImage, summer('labelled'));

      expectSharedMounts(scene).expect(IMAGE).toHaveAttributes({
        decoding: 'async',
        draggable: 'false',
        fetchpriority: 'auto',
        loading: 'lazy',
        sizes: '50vw',
        srcset: '/previews/summer-320.webp 320w, /previews/summer-640.webp 640w',
      });
    });
  });

  it.effect('marks its image loaded once it has loaded, which ends the loading sweep of its frame', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(PreviewImage, summer('labelled'));

      expectSharedMounts(scene).expect(Locator.attr('data-loaded')).toBeAbsent().fire(IMAGE, 'load').expect(Locator.attr('data-loaded')).toHaveCount(1);
    });
  });

  it.effect('marks an image loaded that was complete as it mounted, which sends no load event', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(PreviewImage, summer('labelled'));

      scene.mounted(SETTLE, PreviewImageMessage.LoadedImage()).expect(Locator.attr('data-loaded')).toHaveCount(1);
    });
  });

  it.effect('fetches the main picture first', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(PreviewImage, {
        ...summer('labelled'),
        priority: 'main',
      });

      expectSharedMounts(scene).expect(IMAGE).toHaveAttributes({
        fetchpriority: 'high',
        loading: 'eager',
      });
    });
  });

  it.effect('draws nothing while it pauses a second before the first retry', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(PreviewImage, summer('labelled'));

      expectSharedMounts(scene)
        .fire(IMAGE, 'error')
        .expectHas(
          WaitBeforeRetry.make({
            pause: 1000,
          }),
        )
        .expect(IMAGE)
        .toBeAbsent()
        .expect(Locator.text('Preview unavailable'))
        .toBeAbsent()
        .resolve(WaitBeforeRetry, PreviewImageMessage.CompletedWaitBeforeRetry())
        .expectMount(FADE_IN);
    });
  });

  it.effect('tries a failed preview again eight times, then shows "Preview unavailable"', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(PreviewImage, summer('labelled'));

      failAndRetry(scene, 8).fire(IMAGE, 'error').expectMount(FADE_IN).expect(IMAGE).toBeAbsent().expect(Locator.text('Preview unavailable')).toExist();
    });
  });

  it.effect('shows the crossed-out picture alone, hidden from assistive technology, as an icon fallback', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(PreviewImage, summer('icon'));

      failAndRetry(scene, 8).fire(IMAGE, 'error').expectMount(FADE_IN).expect(Locator.text('Preview unavailable')).toBeAbsent().expect(Locator.attr('data-fallback', 'icon')).toHaveAttribute('aria-hidden', 'true');
    });
  });

  it.effect('draws nothing for a blank fallback', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(PreviewImage, summer('blank'));

      failAndRetry(scene, 8).fire(IMAGE, 'error').expect(Locator.attr('data-fallback')).toBeAbsent().expect(IMAGE).toBeAbsent();
    });
  });
});
