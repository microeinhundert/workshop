import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { structuredLogs } from '@studio/test-kit/features/logs/lib/structured-logs.ts';
import { Array, Effect, ErrorReporter, Layer, Predicate } from 'effect';
import { TestConsole } from 'effect/testing';

import { ignoreCauseLogged, ignoreLogged } from '#src/shared/lib/logged-failures.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';

/**
 * An error reporter that writes one `defect_reported` line to the test console for each cause it is handed.
 */
const loggingReporter = ErrorReporter.layer([
  ErrorReporter.make(({ fiber }) => {
    Effect.runSyncWith(fiber.context)(Effect.logError('defect_reported'));
  }),
]);

/**
 * How many `defect_reported` lines the lines hold.
 */
const reportedCount = (lines: readonly unknown[]) => {
  return Array.filter(lines, (line) => {
    return Predicate.hasProperty(line, 'message') && line.message === 'defect_reported';
  }).length;
};

// A test console per case, so each reads only what its own effect logged.
layer(Layer.merge(structuredLogs, loggingReporter), {
  buildPerTest: true,
})('Logged failures', (it) => {
  it.effect('drops a failure once its event is logged with the failure tag and nothing of its message', () => {
    return Effect.gen(function* () {
      const failure = NotFoundError.make({
        message: 'Draft draft-1 is gone',
      });

      yield* Effect.fail(failure).pipe(ignoreLogged(Effect.logWarning('draft_unread')));

      const lines = yield* TestConsole.logLines;
      assertSome(Array.last(lines), {
        annotations: {
          failure: 'NotFoundError',
        },
        message: 'draft_unread',
      });
    });
  });

  it.effect('logs nothing for an effect that succeeds', () => {
    return Effect.gen(function* () {
      yield* Effect.void.pipe(ignoreLogged(Effect.logWarning('draft_unread')));

      const lines = yield* TestConsole.logLines;
      assert.deepStrictEqual(lines, []);
    });
  });

  it.effect('drops a defect once its event is logged as a defect and the cause is reported', () => {
    return Effect.gen(function* () {
      yield* Effect.die('broken').pipe(ignoreCauseLogged(Effect.logWarning('summary_unsaved')));

      const lines = yield* TestConsole.logLines;
      assertSome(Array.last(lines), {
        annotations: {
          defect: true,
          interrupted: false,
        },
        message: 'summary_unsaved',
      });
      assert.strictEqual(reportedCount(lines), 1);
    });
  });

  it.effect('drops a typed failure once its event is logged with the failure tag and nothing is reported', () => {
    return Effect.gen(function* () {
      yield* Effect.fail(
        NotFoundError.make({
          message: 'Draft draft-1 is gone',
        }),
      ).pipe(ignoreCauseLogged(Effect.logWarning('summary_unsaved')));

      const lines = yield* TestConsole.logLines;
      assertSome(Array.last(lines), {
        annotations: {
          defect: false,
          failure: 'NotFoundError',
          interrupted: false,
        },
        message: 'summary_unsaved',
      });
      assert.strictEqual(reportedCount(lines), 0);
    });
  });

  it.effect('drops an interrupt inside the cause once its event is logged as interrupted and nothing is reported', () => {
    return Effect.gen(function* () {
      yield* Effect.interrupt.pipe(ignoreCauseLogged(Effect.logWarning('summary_unsaved')));

      const lines = yield* TestConsole.logLines;
      assertSome(Array.last(lines), {
        annotations: {
          defect: false,
          interrupted: true,
        },
        message: 'summary_unsaved',
      });
      assert.strictEqual(reportedCount(lines), 0);
    });
  });
});
