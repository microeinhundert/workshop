// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@studio/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { StatePill } from '#src/shared/ui/state-pill/state-pill.ts';

layer(TestHost.layer())('State pill view', (it) => {
  it.effect('reports its state in its tone, with the id other elements refer to', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return StatePill(h, {
          props: {
            tone: 'ready',
          },
        })
          .id('key-state')
          .children('Connected');
      });

      const pill = view.querySelector('span');

      assert.strictEqual(pill?.id, 'key-state');
      assert.strictEqual(pill?.dataset.state, 'ready');
      assert.strictEqual(pill?.textContent, 'Connected');
    });
  });

  it.effect('has no tone unless named', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return StatePill(h).children('Waiting');
      });

      assert.isUndefined(view.querySelector('span')?.dataset.state);
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return StatePill(h, {
          props: {
            tone: 'error',
          },
        }).children('Failed');
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
