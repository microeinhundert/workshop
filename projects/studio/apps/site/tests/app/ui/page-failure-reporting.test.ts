import { assert, layer } from '@effect/vitest';
import { structuredLogs } from '@microeinhundert/test-kit';
import { Array, Cause, Effect, ErrorReporter, Layer, Schema, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { pageFailureReportingLayer } from '#src/app/ui/page-failure-reporting.ts';

/**
 * The lines the page's reporter logs: each carries one error as Effect renders it and its severity.
 */
const FailureLinesSchema = Schema.Array(
  Schema.Struct({
    annotations: Schema.Struct({
      error: Schema.String,
      severity: Schema.String,
    }),
    message: Schema.String,
  }),
);

/**
 * The lines the page's reporter logged so far.
 */
const loggedLines = Effect.gen(function* () {
  const logLines = yield* TestConsole.logLines;

  return yield* Schema.decodeUnknownEffect(FailureLinesSchema)(logLines);
});

/**
 * What the page's reporter logged so far, as each line's message, severity and the first line of its error, which names
 * the error and its message and leaves out the frames.
 */
const loggedFailures = Effect.map(loggedLines, (lines) => {
  return Array.map(lines, (line) => {
    return {
      heading: Array.headNonEmpty(String.split(line.annotations.error, '\n')),
      message: line.message,
      severity: line.annotations.severity,
    };
  });
});

// A test console per case, so each reads only what its own effect logged.
layer(Layer.merge(structuredLogs, pageFailureReportingLayer), {
  buildPerTest: true,
})('Page failure reporting', (it) => {
  it.effect('logs a reported defect as an error line with the error and its severity', () => {
    return Effect.gen(function* () {
      yield* ErrorReporter.report(Cause.die(new Error('the client broke')));

      const failures = yield* loggedFailures;
      assert.deepStrictEqual(failures, [
        {
          heading: 'Error: the client broke',
          message: 'studio_page_failure',
          severity: 'Info',
        },
      ]);
    });
  });

  it.effect('logs one line per error of a cause, each carrying only its own error', () => {
    return Effect.gen(function* () {
      yield* ErrorReporter.report(Cause.combine(Cause.die(new Error('first broke')), Cause.die(new Error('second broke'))));

      const failures = yield* loggedFailures;
      assert.deepStrictEqual(
        Array.map(failures, (failure) => {
          return failure.heading;
        }),
        ['Error: first broke', 'Error: second broke'],
      );
    });
  });

  it.effect('logs the cause chain of an error on the line of that error', () => {
    return Effect.gen(function* () {
      yield* ErrorReporter.report(
        Cause.die(
          new Error('outer', {
            cause: new Error('inner'),
          }),
        ),
      );

      const lines = yield* loggedLines;
      assert.strictEqual(lines.length, 1);
      assert.include(lines[0]?.annotations.error, 'Error: outer');
      assert.include(lines[0]?.annotations.error, 'Error: inner');
    });
  });

  it.effect('logs one line each for the expected failure and the defect of one cause', () => {
    return Effect.gen(function* () {
      yield* ErrorReporter.report(Cause.combine(Cause.fail(new TypeError('expected')), Cause.die(new RangeError('defect'))));

      const failures = yield* loggedFailures;
      assert.deepStrictEqual(
        Array.map(failures, (failure) => {
          return failure.heading;
        }),
        ['TypeError: expected', 'RangeError: defect'],
      );
    });
  });

  it.effect('logs a defect raised inside a span as one line that shows the frame of that span once', () => {
    return Effect.gen(function* () {
      yield* Effect.die(new Error('the client broke')).pipe(Effect.withSpan('load the page'), Effect.tapCause(ErrorReporter.report), Effect.exit);

      const lines = yield* loggedLines;
      assert.strictEqual(lines.length, 1);

      const spanFrames = Array.filter(String.split(lines[0]?.annotations.error ?? '', '\n'), String.includes('at load the page'));
      assert.strictEqual(spanFrames.length, 1);
    });
  });
});
