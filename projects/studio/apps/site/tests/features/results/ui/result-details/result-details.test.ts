// @vitest-environment happy-dom

import { Component } from '@effect/ui';
import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { Array, Effect, Function, Stream } from 'effect';

import { GenerationProgress } from '#src/features/generations/client/progress-queries.ts';
import { ResultInfo } from '#src/features/results/client/result-queries.ts';
import type { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { RefetchResultInfo, ResultDetailsNoDeps } from '#src/features/results/ui/result-details/result-details.ts';
import type { OperationError } from '#src/shared/model/studio-failures.ts';
import { CITING_RESULT } from '#tests/helpers/citing-result.ts';
import { IDLE_PROPS } from '#tests/helpers/result-details-fixtures.ts';

/**
 * The details of {@link CITING_ADDRESS} with their query answered by `fetch`, for a server render.
 */
const detailsAnswering = (fetch: Effect.Effect<typeof ResultInfoSchema.Type, OperationError>) => {
  return ResultDetailsNoDeps.pipe(
    Component.provide([
      ResultInfo.toLayer(fetch.pipe(Function.constant, Effect.succeed)),
      GenerationProgress.toLayer(
        Effect.succeed(() => {
          return Stream.never;
        }),
      ),
      RefetchResultInfo.layer,
    ]),
  );
};

layer(TestHost.layer())('Image details', (it) => {
  it.effect('passes every accessibility check, loading and loaded', () => {
    return Effect.gen(function* () {
      const loading = yield* ssr(detailsAnswering(Effect.never), IDLE_PROPS);
      const loaded = yield* ssr(detailsAnswering(Effect.succeed(CITING_RESULT)), IDLE_PROPS);

      const sections = Array.map(Array.fromIterable(loaded.container.querySelectorAll('section[aria-labelledby]')), (section) => {
        return section.getAttribute('aria-labelledby');
      });

      assert.deepStrictEqual(sections, ['result-facts-title', 'prompt-title', 'references-title', 'layout-title']);
      const violations = [...(yield* accessibilityViolations(loading.container)), ...(yield* accessibilityViolations(loaded.container))];

      assert.deepStrictEqual(violations, []);
    });
  });
});
