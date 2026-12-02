// @vitest-environment happy-dom

import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { Effect } from 'effect';

import { ViewerHost } from '#tests/helpers/image-viewer-fixtures.ts';

layer(TestHost.layer())('Image viewer', (it) => {
  it.effect('passes every accessibility check while closed, leaving the page as it is', () => {
    return Effect.gen(function* () {
      const { container } = yield* ssr(ViewerHost, {
        initialIsOpen: false,
      });

      const violations = yield* accessibilityViolations(container);

      assert.deepStrictEqual(violations, []);
    });
  });
});
