import { assert, describe, it } from '@effect/vitest';
import { Console, Effect } from 'effect';

import { recordedConsole } from '#src/features/logs/lib/recorded-console.ts';

describe('Recorded consoles', () => {
  it.effect('records the error, info and warning lines by their level', () => {
    return Effect.gen(function* () {
      const recorded = yield* recordedConsole;

      yield* Effect.gen(function* () {
        yield* Console.error('broken', 'twice');
        yield* Console.info('started');
        yield* Console.warn('slow');
      }).pipe(Effect.provideService(Console.Console, recorded.console));

      const errors = yield* recorded.loggedLines('error');
      const every = yield* recorded.everyLoggedLine;

      assert.deepStrictEqual(errors, ['broken twice']);
      assert.deepStrictEqual(every, ['broken twice', 'started', 'slow']);
    });
  });
});
