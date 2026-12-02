// @vitest-environment happy-dom

import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { Effect } from 'effect';

import { Owner } from '#tests/helpers/group-addition-count-owner.ts';

layer(TestHost.layer())('Group addition count', (it) => {
  it.effect('passes every accessibility check, unlocked and locked', () => {
    return Effect.gen(function* () {
      const unlocked = yield* ssr(Owner, {
        entry: '3',
        isLeft: false,
        isLocked: false,
      });

      const locked = yield* ssr(Owner, {
        entry: '3',
        isLeft: false,
        isLocked: true,
      });

      const violations = [...(yield* accessibilityViolations(unlocked.container)), ...(yield* accessibilityViolations(locked.container))];

      assert.deepStrictEqual(violations, []);
    });
  });
});
