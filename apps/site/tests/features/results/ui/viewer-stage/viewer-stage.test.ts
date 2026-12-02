// @vitest-environment happy-dom

import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { Effect, Predicate } from 'effect';

import { LOADED, StageHost } from '#tests/helpers/viewer-stage-fixtures.ts';

layer(TestHost.layer())('Viewer stage', (it) => {
  it.effect('marks its images busy while they load or are fetched again, inert only while they are stand-ins, and keeps its close button live', () => {
    return Effect.gen(function* () {
      const stages = yield* Effect.forEach(
        [
          {
            isPlaceholder: true,
            isWaiting: true,
          },
          {
            isPlaceholder: false,
            isWaiting: true,
          },
          LOADED,
        ],
        (props) => {
          return Effect.map(ssr(StageHost, props), ({ container }) => {
            return [container.querySelector('[aria-busy]')?.getAttribute('aria-busy'), Predicate.isNotNull(container.querySelector('[aria-busy] [inert]')), container.querySelector('button')?.closest('[inert]')];
          });
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(stages, [
        ['true', true, null],
        ['true', false, null],
        [undefined, false, null],
      ]);
    });
  });

  it.effect('passes every accessibility check, loading and loaded', () => {
    return Effect.gen(function* () {
      const loading = yield* ssr(StageHost, {
        isPlaceholder: true,
        isWaiting: true,
      });

      const loaded = yield* ssr(StageHost, LOADED);

      const violations = [...(yield* accessibilityViolations(loading.container)), ...(yield* accessibilityViolations(loaded.container))];

      assert.deepStrictEqual(violations, []);
    });
  });
});
