// @vitest-environment happy-dom
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { renderedView } from '@studio/test-kit/rendered-view.ts';
import { Array, Duration, Effect, Option, pipe } from 'effect';

import { Motion } from '#src/primitives/motion/motion.ts';
import { PreviewImageFallback } from '#src/primitives/preview-image/preview-fallback.ts';
import { PreviewImage, PreviewImageMessage, type PreviewImageProps, savedPreview, WaitBeforeRetry } from '#src/primitives/preview-image/preview-image.ts';
import { retryDelay } from '#src/primitives/preview-image/retry-delay.ts';

/**
 * A tile's preview of a summer photo, with the fallback `fallback`.
 */
const summer = (fallback: (typeof PreviewImageProps.Type)['fallback']): typeof PreviewImageProps.Type => {
  return {
    alt: 'Summer',
    class: 'tile',
    fallback,
    sizes: '50vw',
    src: '/previews/summer.webp',
    srcset: '/previews/summer-320.webp 320w, /previews/summer-640.webp 640w',
  };
};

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
 * Fails the preview's image to load, then lets the pause before it is tried again run out, `times` times.
 */
const failAndRetry = (scene: HtmlScene.Steps<typeof PreviewImage>, times: number) => {
  return Array.reduce(Array.range(1, times), scene, (steps) => {
    return steps.fire(IMAGE, 'error').expect(IMAGE).toBeAbsent().resolve(WaitBeforeRetry, PreviewImageMessage.CompletedWaitBeforeRetry()).expectMount(FADE_IN).expect(IMAGE).toExist();
  });
};

layer(TestHost.layer())('PreviewImage', (it) => {
  it.effect('draws the image with its renderings, deferred until it comes near the screen', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(PreviewImage, summer('labelled'));

      scene.expect(IMAGE).toHaveAttributes({
        decoding: 'async',
        draggable: 'false',
        fetchpriority: 'auto',
        loading: 'lazy',
        sizes: '50vw',
        srcset: '/previews/summer-320.webp 320w, /previews/summer-640.webp 640w',
      });
    });
  });

  it.effect('fetches the main picture first', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(PreviewImage, {
        ...summer('labelled'),
        priority: 'main',
      });

      scene.expect(IMAGE).toHaveAttributes({
        fetchpriority: 'high',
        loading: 'eager',
      });
    });
  });

  it.effect('draws nothing while it pauses a second before the first retry', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(PreviewImage, summer('labelled'));

      scene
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

  it.effect('passes every accessibility check as an image and as a labelled fallback', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return h.main.children(
          PreviewImage(h, {
            props: summer('labelled'),
          }),
          PreviewImageFallback(h, {
            props: {
              class: undefined,
              isLabelled: true,
            },
          }),
        );
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});

layer(TestHost.layer())('Preview retries', (it) => {
  it('pause a second, then half as long again each time, eight times', () => {
    const pauses = pipe(
      Array.range(0, 8),
      Array.map((retries) => {
        return Option.map(retryDelay(retries), Duration.toMillis);
      }),
    );

    assert.deepStrictEqual(pauses, [Option.some(1000), Option.some(1500), Option.some(2250), Option.some(3375), Option.some(5062.5), Option.some(7593.75), Option.some(11_390.625), Option.some(17_085.9375), Option.none()]);
  });

  it('keeps no pause before a retry in a history entry, so a preview restored after Back loads its image again', () => {
    const saved = [
      savedPreview({
        phase: 'retrying',
        retries: 2,
      }),
      savedPreview({
        phase: 'failed',
        retries: 8,
      }),
    ];

    assert.deepStrictEqual(saved, [
      {
        phase: 'loading',
        retries: 2,
      },
      {
        phase: 'failed',
        retries: 8,
      },
    ]);
  });
});
