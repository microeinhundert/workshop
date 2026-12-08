// @vitest-environment happy-dom

import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { Array, Effect, Predicate } from 'effect';

import { IMAGES, SlideHost, type SlideHostProps } from '#tests/helpers/viewer-slide-fixtures.ts';

import styles from '#src/features/results/ui/viewer-slide/viewer-slide.module.css';
import ambient from '@microeinhundert/studio-ui/shared/ui/ambient-backdrop/ambient-backdrop.module.css';
import position from '@microeinhundert/studio-ui/shared/ui/viewer-position/viewer-position.module.css';
import title from '@microeinhundert/studio-ui/shared/ui/viewer-title/viewer-title.module.css';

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
          slide.querySelector(`.${ambient.backdrop}`)?.getAttribute('aria-hidden'),
          slide.querySelector(`.${title.title}`)?.textContent,
          slide.querySelector(`.${position.position}`)?.textContent,
        ],
        ['slide-draft-ready', `${IMAGES.get('ready').label}, 2 of 3`, IMAGES.get('ready').label, 'true', 'Nov 19, 2026', '2 of 3'],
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

  it.effect('tells why an image did not finish in plain words, with what to change for a moderation refusal, and offers to try again', () => {
    return Effect.gen(function* () {
      const moderated = yield* renderedSlide({
        image: 'moderated',
        isPlaceholder: false,
        isShown: true,
      });

      const failed = yield* renderedSlide({
        image: 'failed',
        isPlaceholder: false,
        isShown: true,
      });

      const generating = yield* renderedSlide({
        image: 'generating',
        isPlaceholder: false,
        isShown: true,
      });

      assert.deepStrictEqual(
        [moderated.querySelector(`.${styles.note}`)?.textContent, failed.querySelector(`.${styles.note}`)?.textContent, moderated.querySelector('#retry')?.textContent, failed.querySelector('#retry')?.textContent, generating.querySelector('#retry')],
        ['The image service’s moderation flagged: violence. Change the prompt or the reference images, then try again.', 'The image service reported an error and sent no picture.', 'Try again', 'Try again', null],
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

      assert.deepStrictEqual([slide.querySelector(`.${styles.placeholder}`), Predicate.isNull(slide.querySelector(`.${title.title} [data-placeholder]`))], [null, false]);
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
