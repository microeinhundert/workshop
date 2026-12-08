// @vitest-environment happy-dom

import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { Effect, Layer } from 'effect';

import { groupsPageAnswering, NEWEST, NO_GROUPS, ONE_GROUP } from '#tests/helpers/groups-page-fixtures.ts';
import { viewerInUtc } from '#tests/helpers/viewer-zone.ts';

layer(viewerInUtc.pipe(Layer.provideMerge(TestHost.layer())))('Groups page', (it) => {
  it.effect('passes every accessibility check, loading, loaded and empty', () => {
    return Effect.gen(function* () {
      const loading = yield* ssr(groupsPageAnswering(Effect.never), NEWEST);
      const loaded = yield* ssr(groupsPageAnswering(Effect.succeed(ONE_GROUP)), NEWEST);
      const empty = yield* ssr(groupsPageAnswering(Effect.succeed(NO_GROUPS)), NEWEST);

      const violations = [...(yield* accessibilityViolations(loading.container)), ...(yield* accessibilityViolations(loaded.container)), ...(yield* accessibilityViolations(empty.container))];

      assert.deepStrictEqual(violations, []);
    });
  });
});
