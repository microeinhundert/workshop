import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Effect, Runtime } from 'effect';
import { CliOutput, Command } from 'effect/cli';

import { commandRuns } from '#src/features/cli/lib/command-runs.ts';
import { printedBy } from '#src/features/logs/lib/console-output.ts';
import { Refused } from '#tests/helpers/command-failures.ts';

/**
 * A command that refuses.
 */
const refusing = Command.make('refuse', {}, () => {
  return Effect.fail(
    Refused.make({
      message: 'no way',
    }),
  );
});

/**
 * A command that fails with a value that is no object.
 */
const failingPlainly = Command.make('plain', {}, () => {
  return Effect.fail('plain failure');
});

layer(NodeServices.layer, {
  buildPerTest: true,
})('Command runs', (it) => {
  it.effect('print the help without colours, whatever formatter the surrounding program installed', () => {
    return Effect.gen(function* () {
      const printed = yield* printedBy(
        commandRuns(refusing)(['--help']).pipe(
          Effect.provideService(
            CliOutput.Formatter,
            CliOutput.defaultFormatter({
              colors: true,
            }),
          ),
        ),
      );

      assert.include(printed.logText, 'refuse');
      assert.notInclude(printed.logText, '\u001B[');
    });
  });

  it.effect('fail with the refusal as a whole instance, equal to one made fresh', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(commandRuns(refusing)([]));

      deepStrictEqual(
        failure,
        Refused.make({
          message: 'no way',
        }),
      );
      assert.instanceOf(failure, Refused);
    });
  });

  it.effect('still print the refusal to standard error, once, as the command line would', () => {
    return Effect.gen(function* () {
      const printed = yield* printedBy(Effect.flip(commandRuns(refusing)([])));

      assert.include(printed.errorText, 'no way');
    });
  });

  it.effect('give the failure without the mark that `Command.runWith` leaves on it once it printed it', () => {
    return Effect.gen(function* () {
      const reported = yield* Effect.flip(
        Command.runWith(refusing, {
          version: '0.0.0',
        })([]),
      );

      const copied = yield* Effect.flip(commandRuns(refusing)([]));

      assert.strictEqual(Runtime.getErrorReported(reported), false);
      assert.strictEqual(Runtime.getErrorReported(copied), true);
    });
  });

  it.effect('pass a failure that is no object on as it is', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(commandRuns(failingPlainly)([]));

      assert.strictEqual(failure, 'plain failure');
    });
  });
});
