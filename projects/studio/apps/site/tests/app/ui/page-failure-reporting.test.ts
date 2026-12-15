import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { structuredLogs } from '@microeinhundert/test-kit';
import { Array, Cause, Effect, ErrorReporter, Layer } from 'effect';
import { TestConsole } from 'effect/testing';

import { pageFailureReportingLayer } from '#src/app/ui/page-failure-reporting.ts';

/**
 * An error whose stack is its heading alone, so a test reads the line the reporter logs without engine frames.
 */
class PlainError extends Error {
  override stack = `Error: ${this.message}`;
}

const plainError = (message: string) => {
  return new PlainError(message);
};

// A test console per case, so each reads only what its own effect logged.
layer(Layer.merge(structuredLogs, pageFailureReportingLayer), {
  buildPerTest: true,
})('Page failure reporting', (it) => {
  it.effect('logs a reported defect as an error line that carries the error and its severity', () => {
    return Effect.gen(function* () {
      yield* ErrorReporter.report(Cause.die(plainError('the client broke')));

      const lines = yield* TestConsole.logLines;
      assertSome(Array.last(lines), {
        annotations: {
          error: 'Error: the client broke',
          severity: 'Info',
        },
        message: 'studio_page_failure',
      });
    });
  });

  it.effect('logs one line per error of a cause, each carrying only its own error', () => {
    return Effect.gen(function* () {
      yield* ErrorReporter.report(Cause.combine(Cause.die(plainError('first broke')), Cause.die(plainError('second broke'))));

      const lines = yield* TestConsole.logLines;
      assert.deepStrictEqual(lines, [
        {
          annotations: {
            error: 'Error: first broke',
            severity: 'Info',
          },
          message: 'studio_page_failure',
        },
        {
          annotations: {
            error: 'Error: second broke',
            severity: 'Info',
          },
          message: 'studio_page_failure',
        },
      ]);
    });
  });
});
