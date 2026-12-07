import { NodeServices } from '@effect/platform-node';
import { assert, describe, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { wrapperLint } from '#tests/helpers/wrapper-lint.ts';

/**
 * An `Effect.fn` that returns early on success and ends with `return yield*` of a failure, the form
 * `effecttsgo/missing-return-yield-star` asks for.
 */
const RETURN_YIELD_STAR = `
  import { Effect } from 'effect';

  /**
   * Checks a flag.
   */
  export const check = Effect.fn('check')(function* (ok: boolean) {
    if (ok) {
      return;
    }

    return yield* Effect.fail('not ok');
  });
`;

/**
 * The same function with `yield*` of the failure and no `return`, as a control that the wrapper still reports it.
 */
const BARE_YIELD_STAR = `
  import { Effect } from 'effect';

  /**
   * Checks a flag.
   */
  export const check = Effect.fn('check')(function* (ok: boolean) {
    if (ok) {
      return;
    }

    yield* Effect.fail('not ok');
  });
`;

describe('the early return of an Effect.fn that ends with a failing yield*', () => {
  layer(NodeServices.layer)('run through the effect-tsgo wrapper', (wrapped) => {
    wrapped.effect(
      'reports neither consistent-return nor missing-return-yield-star for `return yield* failure`',
      () => {
        return Effect.gen(function* () {
          const run = yield* wrapperLint(RETURN_YIELD_STAR);

          assert.notInclude(run.output, 'consistent-return');
          assert.notInclude(run.output, 'missing-return-yield-star');
        });
      },
      60_000,
    );

    wrapped.effect(
      'still reports a failing yield* without return, so the effect-tsgo rule owns the form',
      () => {
        return Effect.gen(function* () {
          const run = yield* wrapperLint(BARE_YIELD_STAR);

          assert.include(run.output, 'missing-return-yield-star');
          assert.notInclude(run.output, 'consistent-return');
        });
      },
      60_000,
    );
  });
});
