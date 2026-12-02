// @vitest-environment happy-dom

import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { Array, Effect, pipe } from 'effect';

import { STEP_ATTRIBUTE } from '#src/shared/ui/snap-strip/slide-steps.ts';
import { reducedMotionCss } from '#tests/helpers/reduced-motion.ts';
import { Album } from '#tests/helpers/snap-strip-fixtures.ts';

import styles from '#src/shared/ui/snap-strip/snap-strip.module.css';

layer(TestHost.layer())('SnapStrip', (it) => {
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
