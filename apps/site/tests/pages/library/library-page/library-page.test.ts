// @vitest-environment happy-dom

import { ssr } from '@effect/ui/html/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { Effect } from 'effect';

import { pageLayer } from '#tests/helpers/library-page-fixtures.ts';
import { libraryPageAnswering, newest, NO_IMAGES, TWO_IMAGES } from '#tests/helpers/library-page-scenes.ts';

layer(pageLayer)('Library page', (it) => {
  it.effect('passes every accessibility check, loading, loaded and empty', () => {
    return Effect.gen(function* () {
      const loading = yield* ssr(libraryPageAnswering(Effect.never), newest());
      const loaded = yield* ssr(libraryPageAnswering(Effect.succeed(TWO_IMAGES)), newest());
      const empty = yield* ssr(libraryPageAnswering(Effect.succeed(NO_IMAGES)), newest('favorites'));

      const violations = [...(yield* accessibilityViolations(loading.container)), ...(yield* accessibilityViolations(loaded.container)), ...(yield* accessibilityViolations(empty.container))];

      assert.deepStrictEqual(violations, []);
    });
  });
});
