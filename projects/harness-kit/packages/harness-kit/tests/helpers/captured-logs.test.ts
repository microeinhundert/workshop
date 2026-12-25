import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { capturedLogs } from '#tests/helpers/captured-logs.ts';

describe('capturedLogs', () => {
  it.effect('captures a warning and lets no line reach the console', () => {
    return Effect.gen(function* () {
      const { lines } = yield* capturedLogs(Effect.logWarning('heard'));

      const printed = yield* TestConsole.logLines;
      const reported = yield* TestConsole.errorLines;

      assert.lengthOf(lines, 1);
      assert.isTrue(Option.exists(Array.head(lines), String.includes(' message=heard')));
      assert.deepStrictEqual([printed, reported], [[], []]);
    });
  });

  it.effect('captures a debug line', () => {
    return Effect.gen(function* () {
      const { lines } = yield* capturedLogs(Effect.logDebug('whispered'));

      assert.lengthOf(lines, 1);
      assert.isTrue(Option.exists(Array.head(lines), String.includes(' level=DEBUG ')));
      assert.isTrue(Option.exists(Array.head(lines), String.includes(' message=whispered')));
    });
  });
});
