// @vitest-environment happy-dom

import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { Effect, Predicate } from 'effect';

import { LOADED, StageHost } from '#tests/helpers/viewer-stage-fixtures.ts';

import styles from '#src/features/results/ui/viewer-stage/viewer-stage.module.css';

layer(TestHost.layer())('Viewer stage', (it) => {
  it.effect('marks its images busy while they load or are fetched again, inert only while they are stand-ins, and keeps its close button live', () => {
    return Effect.gen(function* () {
      const stages = yield* Effect.forEach(
        [
          {
            ...LOADED,
            isPlaceholder: true,
            isWaiting: true,
          },
          {
            ...LOADED,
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

  it.effect('clears the lane of the arrows the Details sheet would cover, while the sheet is open', () => {
    return Effect.gen(function* () {
      const closed = yield* ssr(StageHost, LOADED);

      const open = yield* ssr(StageHost, {
        ...LOADED,
        isDetailsOpen: true,
      });

      assert.deepStrictEqual([closed.container.querySelector(`.${styles.detailsOpen}`), Predicate.isNotNull(open.container.querySelector(`.${styles.detailsOpen}`))], [null, true]);
    });
  });

  it.effect('passes every accessibility check, loading and loaded', () => {
    return Effect.gen(function* () {
      const loading = yield* ssr(StageHost, {
        ...LOADED,
        isPlaceholder: true,
        isWaiting: true,
      });

      const loaded = yield* ssr(StageHost, LOADED);

      const violations = [...(yield* accessibilityViolations(loading.container)), ...(yield* accessibilityViolations(loaded.container))];

      assert.deepStrictEqual(violations, []);
    });
  });
});
