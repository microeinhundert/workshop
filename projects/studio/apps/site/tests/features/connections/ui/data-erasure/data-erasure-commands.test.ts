import { assert, layer } from '@effect/vitest';
import { Array, Cause, Effect, Exit, Fiber, MutableRef } from 'effect';

import { settleErasure } from '#src/features/connections/ui/data-erasure/data-erasure-commands.ts';
import { DataErasureMessage } from '#src/features/connections/ui/data-erasure/data-erasure-messages.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { defectRecording, ReportedDefects } from '#tests/helpers/reported-defects.ts';

/**
 * The failure the Worker answers an erasure with while a generation runs.
 */
const GENERATION_RUNNING = OperationError.make({
  message: 'A generation may still be running.',
});

// A record of reports per case, so each reads only what its own effect reported.
layer(defectRecording, {
  buildPerTest: true,
})('Data erasure settling', (it) => {
  it.effect('answers the success message when everything was erased', () => {
    return Effect.gen(function* () {
      const message = yield* settleErasure(Effect.void);

      assert.deepStrictEqual(message, DataErasureMessage.SucceededEraseAll());
    });
  });

  it.effect('answers the failure message with the Worker’s own message when the erasure failed', () => {
    return Effect.gen(function* () {
      const message = yield* settleErasure(Effect.fail(GENERATION_RUNNING));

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

  it.effect('reports the defect of the erasure to the error reporters exactly once', () => {
    return Effect.gen(function* () {
      const reportedDefects = yield* ReportedDefects;

      yield* settleErasure(Effect.die('the client broke'));

      const causes = MutableRef.get(reportedDefects);
      assert.lengthOf(causes, 1);
      assert.deepStrictEqual(Array.map(causes, Cause.pretty), [Cause.pretty(Cause.die('the client broke'))]);
    });
  });

  it.effect('reports nothing when the erasure failed with a typed failure', () => {
    return Effect.gen(function* () {
      const reportedDefects = yield* ReportedDefects;

      yield* settleErasure(Effect.fail(GENERATION_RUNNING));

      assert.deepStrictEqual(MutableRef.get(reportedDefects), []);
    });
  });

  it.effect('stays interrupted and reports nothing when the erasure is interrupted', () => {
    return Effect.gen(function* () {
      const reportedDefects = yield* ReportedDefects;

      const fiber = yield* Effect.forkChild(settleErasure(Effect.interrupt));
      const exit = yield* Fiber.await(fiber);

      assert.isTrue(Exit.hasInterrupts(exit));
      assert.deepStrictEqual(MutableRef.get(reportedDefects), []);
    });
  });
});
