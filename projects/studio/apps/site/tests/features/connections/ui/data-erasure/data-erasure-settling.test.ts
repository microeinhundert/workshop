import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { DataErasureMessage } from '#src/features/connections/ui/data-erasure/data-erasure-messages.ts';
import { settleErasure } from '#src/features/connections/ui/data-erasure/data-erasure-settling.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';

describe('Data erasure settling', () => {
  it.effect('answers the success message when everything was erased', () => {
    return Effect.gen(function* () {
      const message = yield* settleErasure(Effect.void);

      assert.deepStrictEqual(message, DataErasureMessage.SucceededEraseAll());
    });
  });

  it.effect('answers the failure message with the Worker’s own message when the erasure failed', () => {
    return Effect.gen(function* () {
      const message = yield* settleErasure(
        Effect.fail(
          OperationError.make({
            message: 'A generation may still be running.',
          }),
        ),
      );

      assert.deepStrictEqual(
        message,
        DataErasureMessage.FailedEraseAll({
          message: 'A generation may still be running.',
        }),
      );
    });
  });

  it.effect('answers the failure message when the erasure died, so the page does not wait for an answer that never comes', () => {
    return Effect.gen(function* () {
      const message = yield* settleErasure(Effect.die('the client broke'));

      assert.deepStrictEqual(
        message,
        DataErasureMessage.FailedEraseAll({
          message: 'Studio ran into an unexpected problem. Reload the page to try again.',
        }),
      );
    });
  });
});
