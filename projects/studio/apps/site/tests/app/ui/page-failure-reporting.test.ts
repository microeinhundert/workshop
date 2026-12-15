import { assert, describe, it } from '@effect/vitest';
import { Cause, Effect, ErrorReporter, Logger, MutableRef } from 'effect';

import { pageFailureReportingLayer } from '#src/app/ui/page-failure-reporting.ts';

describe('Page failure reporting', () => {
  it.effect('logs a reported cause as an error line carrying the cause', () => {
    return Effect.gen(function* () {
      const lines = MutableRef.make<ReadonlyArray<{ readonly level: string; readonly message: ReadonlyArray<unknown> }>>([]);

      const capturing = Logger.layer([
        Logger.make(({ logLevel, message }) => {
          MutableRef.update(lines, (earlier) => {
            return [
              ...earlier,
              {
                level: logLevel,
                message: Array.isArray(message) ? message : [message],
              },
            ];
          });
        }),
      ]);

      const cause = Cause.die('the client broke');

      yield* ErrorReporter.report(cause).pipe(Effect.provide([pageFailureReportingLayer, capturing]));

      assert.deepStrictEqual(MutableRef.get(lines), [
        {
          level: 'Error',
          message: ['studio_page_failure', cause],
        },
      ]);
    });
  });
});
