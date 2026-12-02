// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { SectionTitle } from '#src/shared/ui/section-title/section-title.ts';

import styles from '#src/shared/ui/section-title/section-title.module.css';

/**
 * Renders a section title that reads Dates.
 */
const renderedTitle = renderedView((h) => {
  return h.section.children(SectionTitle(h).children('Dates'));
});

layer(TestHost.layer())('SectionTitle view', (it) => {
  it.effect('is a third-level heading of the title look that holds the caller’s words', () => {
    return Effect.gen(function* () {
      const view = yield* renderedTitle;
      const title = view.querySelector('h3');

      assert.strictEqual(title?.className, styles.title);
      assert.strictEqual(title?.textContent, 'Dates');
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
