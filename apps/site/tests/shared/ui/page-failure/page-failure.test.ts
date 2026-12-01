// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@studio/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { PageFailure } from '#src/shared/ui/page-failure/page-failure.ts';

/**
 * A page whose query failed with the message.
 */
const renderedFailure = () => {
  return renderedView((h) => {
    return h.main.children(
      PageFailure(h, {
        props: {
          message: 'The listing could not load.',
        },
      }),
    );
  });
};

layer(TestHost.layer())('Page failure', (it) => {
  it.effect('announces the failure as an alert under its title and icon, and offers the way back to the library', () => {
    return Effect.gen(function* () {
      const view = yield* renderedFailure();
      const failure = view.querySelector('#failure-state');

      assert.deepStrictEqual([failure?.querySelector('h2')?.textContent, failure?.querySelector('p[role="alert"]')?.textContent, failure?.querySelector('a')?.getAttribute('href')], ['Something went wrong', 'The listing could not load.', '/library']);
      assert.isNotNull(failure?.querySelector('svg'));
    });
  });

  it.effect('has no accessibility violations', () => {
    return Effect.gen(function* () {
      const view = yield* renderedFailure();

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
