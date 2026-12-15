import { layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { structuredLogs } from '@microeinhundert/test-kit';
import { Array, Cause, Effect, ErrorReporter, Layer } from 'effect';
import { TestConsole } from 'effect/testing';

import { pageFailureReportingLayer } from '#src/app/ui/page-failure-reporting.ts';

// A test console per case, so each reads only what its own effect logged.
layer(Layer.merge(structuredLogs, pageFailureReportingLayer), {
  buildPerTest: true,
})('Page failure reporting', (it) => {
  it.effect('logs a reported cause as an error line that carries the cause', () => {
    return Effect.gen(function* () {
      yield* ErrorReporter.report(Cause.die('the client broke'));

      const lines = yield* TestConsole.logLines;
      assertSome(Array.last(lines), {
        annotations: {
          cause: 'Error: the client broke',
        },
        message: 'studio_page_failure',
      });
    });
  });
});
