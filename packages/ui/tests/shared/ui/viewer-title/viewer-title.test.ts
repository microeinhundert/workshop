// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { ViewerTitle } from '#src/shared/ui/viewer-title/viewer-title.ts';

import styles from '#src/shared/ui/viewer-title/viewer-title.module.css';

/**
 * Renders the title of a viewer that reads Nov 28, 2026.
 */
const renderedTitle = renderedView((h) => {
  return ViewerTitle(h, {
    view: [h.strong.children('Nov 28, 2026')],
  });
});

layer(TestHost.layer())('ViewerTitle view', (it) => {
  it.effect('is a header of the title look that holds the caller’s words', () => {
    return Effect.gen(function* () {
      const view = yield* renderedTitle;
      const title = view.querySelector('header');

      assert.deepStrictEqual([title?.className, title?.querySelector('strong')?.textContent], [styles.title, 'Nov 28, 2026']);
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedTitle;
      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
