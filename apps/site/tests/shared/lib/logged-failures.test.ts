import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { structuredLogs } from '@studio/test-kit/features/logs/lib/structured-logs.ts';
import { Array, Effect, ErrorReporter, Layer, Option, Predicate } from 'effect';
import { TestConsole } from 'effect/testing';

import { ignoreCauseLogged, ignoreLogged, optionalCauseLogged } from '#src/shared/lib/logged-failures.ts';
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

// The block shares one test console, so each case reads the line its own effect wrote last.
layer(Layer.merge(structuredLogs, loggingReporter))('Logged failures', (it) => {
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
      const before = yield* TestConsole.logLines;

      yield* Effect.void.pipe(ignoreLogged(Effect.logWarning('draft_unread')));

      const after = yield* TestConsole.logLines;
      assert.lengthOf(after, before.length);
    });
  });

  it.effect('drops a defect once its event is logged as a defect and the cause is reported', () => {
    return Effect.gen(function* () {
      const linesBefore = yield* TestConsole.logLines;
      const before = reportedCount(linesBefore);

      yield* Effect.die('broken').pipe(ignoreCauseLogged(Effect.logWarning('summary_unsaved')));

      const lines = yield* TestConsole.logLines;
      assertSome(Array.last(lines), {
        annotations: {
          defect: true,
          interrupted: false,
        },
        message: 'summary_unsaved',
      });
      assert.strictEqual(reportedCount(lines), before + 1);
    });
  });

  it.effect('drops a typed failure once its event is logged with the failure tag and nothing is reported', () => {
    return Effect.gen(function* () {
      const linesBefore = yield* TestConsole.logLines;
      const before = reportedCount(linesBefore);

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
      assert.strictEqual(reportedCount(lines), before);
    });
  });

  it.effect('answers the value of an effect that succeeds as some and logs nothing', () => {
    return Effect.gen(function* () {
      const before = yield* TestConsole.logLines;

      const answer = yield* Effect.succeed(7).pipe(optionalCauseLogged(Effect.logWarning('value_unread')));

      const after = yield* TestConsole.logLines;
      assert.deepStrictEqual([answer, after.length], [Option.some(7), before.length]);
    });
  });

  it.effect('answers none for a defect, logging it as a defect and reporting it', () => {
    return Effect.gen(function* () {
      const linesBefore = yield* TestConsole.logLines;
      const before = reportedCount(linesBefore);

      const answer = yield* Effect.die('broken').pipe(optionalCauseLogged(Effect.logWarning('value_unread')));

      const lines = yield* TestConsole.logLines;
      assert.isTrue(Option.isNone(answer));
      assertSome(Array.last(lines), {
        annotations: {
          defect: true,
          interrupted: false,
        },
        message: 'value_unread',
      });
      assert.strictEqual(reportedCount(lines), before + 1);
    });
  });

  it.effect('answers none for a typed failure, logging its tag and reporting nothing', () => {
    return Effect.gen(function* () {
      const linesBefore = yield* TestConsole.logLines;
      const before = reportedCount(linesBefore);

      const answer = yield* Effect.fail(
        NotFoundError.make({
          message: 'Draft draft-1 is gone',
        }),
      ).pipe(optionalCauseLogged(Effect.logWarning('value_unread')));

      const lines = yield* TestConsole.logLines;
      assert.isTrue(Option.isNone(answer));
      assertSome(Array.last(lines), {
        annotations: {
          defect: false,
          failure: 'NotFoundError',
          interrupted: false,
        },
        message: 'value_unread',
      });
      assert.strictEqual(reportedCount(lines), before);
    });
  });

  it.effect('drops an interrupt inside the cause once its event is logged as interrupted and nothing is reported', () => {
    return Effect.gen(function* () {
      const linesBefore = yield* TestConsole.logLines;
      const before = reportedCount(linesBefore);

      yield* Effect.interrupt.pipe(ignoreCauseLogged(Effect.logWarning('summary_unsaved')));

      const lines = yield* TestConsole.logLines;
      assertSome(Array.last(lines), {
        annotations: {
          defect: false,
          interrupted: true,
        },
        message: 'summary_unsaved',
      });
      assert.strictEqual(reportedCount(lines), before);
    });
  });
});
