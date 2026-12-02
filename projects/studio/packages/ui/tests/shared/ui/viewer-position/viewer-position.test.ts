// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { ViewerPosition } from '#src/shared/ui/viewer-position/viewer-position.ts';

import styles from '#src/shared/ui/viewer-position/viewer-position.module.css';

/**
 * Renders the position of a viewer that reads 2 of 4.
 */
const renderedPosition = renderedView((h) => {
  return ViewerPosition(h, {
    props: '2 of 4',
  });
});

layer(TestHost.layer())('ViewerPosition view', (it) => {
  it.effect('is a span of the position look that holds the caller’s words', () => {
    return Effect.gen(function* () {
      const view = yield* renderedPosition;
      const position = view.querySelector('span');

      assert.deepStrictEqual([position?.className, position?.textContent], [styles.position, '2 of 4']);
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedPosition;
      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
