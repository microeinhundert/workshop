import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';
import { TestConsole } from 'effect/testing';

import { structuredLogs } from '#src/features/logs/lib/structured-logs.ts';

// A test console per case, so each reads only what its own run printed.
layer(structuredLogs, {
  buildPerTest: true,
})('Structured logs', (it) => {
  it.effect('logs each message as a structured line with its annotations', () => {
    return Effect.gen(function* () {
      yield* Effect.logInfo('saved').pipe(Effect.annotateLogs('image', 'one'));

      const lines = yield* TestConsole.logLines;

      assert.deepStrictEqual(lines, [
        {
          annotations: {
            image: 'one',
          },
          message: 'saved',
        },
      ]);
    });
  });
});
