// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { SkipLink } from '#src/shared/ui/skip-link/skip-link.ts';

layer(TestHost.layer())('Skip link view', (it) => {
  it.effect('jumps to the page content', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return SkipLink(h);
      });

      const link = view.querySelector('a');

      assert.strictEqual(link?.getAttribute('href'), '#main');
      assert.strictEqual(link?.textContent, 'Skip to content');
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return SkipLink(h);
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
