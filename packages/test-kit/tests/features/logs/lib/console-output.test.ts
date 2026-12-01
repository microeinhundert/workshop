import { assert, it } from '@effect/vitest';
import { Console, Effect } from 'effect';

import { printedBy } from '#src/features/logs/lib/console-output.ts';

it.effect('gives only the lines an effect printed, not those printed before it, beside its value', () => {
  return Effect.gen(function* () {
    yield* Console.log('earlier');
    yield* Console.error('earlier failure');

    const printed = yield* printedBy(Console.log('mine').pipe(Effect.andThen(Console.error('my failure')), Effect.as(7)));

    assert.deepStrictEqual(printed, {
      errorLines: ['my failure'],
      logLines: ['mine'],
      value: 7,
    });
  });
});

it.effect('gives no lines for an effect that printed nothing', () => {
  return Effect.gen(function* () {
    yield* Console.log('earlier');

    const printed = yield* printedBy(Effect.void);

    assert.deepStrictEqual(printed, {
      errorLines: [],
      logLines: [],
      value: undefined,
    });
  });
});
