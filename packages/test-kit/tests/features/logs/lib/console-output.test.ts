import { assert, describe, it } from '@effect/vitest';
import { Console, Effect } from 'effect';

import { printedBy, printedText } from '#src/features/logs/lib/console-output.ts';

it.effect('gives only the lines an effect printed, not those printed before it, beside its value', () => {
  return Effect.gen(function* () {
    yield* Console.log('earlier');
    yield* Console.error('earlier failure');

    const printed = yield* printedBy(Console.log('mine').pipe(Effect.andThen(Console.error('my failure')), Effect.as(7)));

    assert.deepStrictEqual(printed, {
      errorLines: ['my failure'],
      errorText: 'my failure',
      logLines: ['mine'],
      logText: 'mine',
      value: 7,
    });
  });
});

it.effect('gives each argument of a call a line of its own, as the test console keeps them', () => {
  return Effect.gen(function* () {
    const printed = yield* printedBy(Console.log('first', 'second').pipe(Effect.andThen(Console.error('third', 'fourth'))));

    assert.deepStrictEqual(printed.logLines, ['first', 'second']);
    assert.strictEqual(printed.logText, 'first\nsecond');
    assert.strictEqual(printed.errorText, 'third\nfourth');
  });
});

it.effect('gives each stream as text, one line per printed value, a value that is no text as its JSON', () => {
  return Effect.gen(function* () {
    const printed = yield* printedBy(
      Console.log('first').pipe(
        Effect.andThen(
          Console.log({
            second: 2,
          }),
        ),
        Effect.andThen(Console.error('third')),
      ),
    );

    assert.strictEqual(printed.logText, 'first\n{\n  "second": 2\n}');
    assert.strictEqual(printed.errorText, 'third');
  });
});

it.effect('gives no lines for an effect that printed nothing', () => {
  return Effect.gen(function* () {
    yield* Console.log('earlier');

    const printed = yield* printedBy(Effect.void);

    assert.deepStrictEqual(printed, {
      errorLines: [],
      errorText: '',
      logLines: [],
      logText: '',
      value: undefined,
    });
  });
});

it.live('fails with a defect that names the missing TestConsole where the effect runs on another console', () => {
  return Effect.gen(function* () {
    const defect = yield* printedBy(Effect.void).pipe(Effect.catchDefect(Effect.succeed));

    assert.strictEqual(
      defect,
      'printedBy: the console is no TestConsole, so it keeps no lines to read. Run the effect in `it.effect` or a `layer(…)` block, which provide one, or provide `TestConsole.layer` (`effect/testing`); `it.live` has none, and neither has a block with `excludeTestServices: true`.',
    );
  });
});

describe('The text of the lines a console kept', () => {
  it('is one line per printed value, a value that is no text as its JSON', () => {
    assert.strictEqual(
      printedText([
        'first',
        {
          second: 2,
        },
      ]),
      'first\n{\n  "second": 2\n}',
    );
  });
});
