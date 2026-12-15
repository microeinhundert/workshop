import { assert, layer } from '@effect/vitest';
import { structuredLogs } from '@microeinhundert/test-kit';
import { Array, Cause, Effect, ErrorReporter, Layer, Schema, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { pageFailureReportingLayer } from '#src/app/ui/page-failure-reporting.ts';

/**
 * The lines the page's reporter logs: each carries one error's stack and its severity.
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
 * What the page's reporter logged so far, as each line's message, severity and the first line of its error's stack,
 * which names the error and its message and leaves out the frames.
 */
const loggedFailures = Effect.gen(function* () {
  const logLines = yield* TestConsole.logLines;
  const lines = yield* Schema.decodeUnknownEffect(FailureLinesSchema)(logLines);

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
});
