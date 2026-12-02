// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { PageTransition } from '#src/shared/ui/page-transition/page-transition.ts';

layer(TestHost.layer())('PageTransition', (it) => {
  it.effect('passes every accessibility check, adding nothing to the page it holds', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return h.main.children(
          PageTransition(h, {
            props: {
              isEntering: true,
              path: '/library',
            },
          }).children(h.h1.children('Library')),
        );
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
      assert.strictEqual(view.querySelector('main')?.innerHTML, '<div><h1>Library</h1></div>');
    });
  });
});
