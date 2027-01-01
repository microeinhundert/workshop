import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { commandRuns, printedBy, printing, scriptedSpawner, type StartedProcess, temporaryDirectory, withEnvironment } from '@microeinhundert/test-kit';
import { Array, Effect, Function, Layer, Option, Ref, String } from 'effect';
import { CliError } from 'effect/cli';
import { Digest } from 'effect/crypto';
import { ChildProcessSpawner } from 'effect/process';

import { dashboardCommand } from '#src/app/cli/dashboard-command.ts';

/**
 * Runs `dashboard` in a home folder that knows only the trial page, where one file of the repository is not committed:
 * gives what it printed, and what a person reads when it stops.
 */
const stopped = Effect.fnUntraced(function* (
  args: readonly string[],
  environment: (home: string) => {
    readonly [key: string]: string;
  },
) {
  const started = yield* Ref.make<readonly StartedProcess[]>([]);

  const home = yield* temporaryDirectory({
    '.config/owner-dashboard/trial-page': '00000000-0000-4000-8000-000000000002',
  });

  const { logText, value } = yield* commandRuns(dashboardCommand)(args).pipe(
    Effect.flip,
    Effect.provideService(
      ChildProcessSpawner.ChildProcessSpawner,
      scriptedSpawner(started, (line) => {
        return printing(String.includes(line, 'ls-files') ? 'page/new.ts\0' : '');
      }),
    ),
    withEnvironment(environment(home)),
    printedBy,
  );

  const programs = yield* Ref.get(started);

  return {
    logText,
    message: Option.fromUndefinedOr(CliError.getUserMessage(value)),
    programs,
  };
});

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))('dashboard prepare', (it) => {
  it.effect('stops before any program where nothing says which home folder it is', () => {
    return Effect.gen(function* () {
      const { logText, message, programs } = yield* stopped(['prepare'], Function.constant({}));

      assert.deepStrictEqual(message, Option.some('The variable HOME is not set, so the address of the page cannot be found.'));
      assert.strictEqual(logText, '');
      assert.isTrue(Array.isReadonlyArrayEmpty(programs));
    });
  });

  it.effect('looks for the trial page only where it is asked for, and stops on what is not committed', () => {
    return Effect.gen(function* () {
      const forOwner = yield* stopped(['prepare'], (home) => {
        return {
          HOME: home,
        };
      });

      const forTrial = yield* stopped(['prepare', '--trial'], (home) => {
        return {
          HOME: home,
        };
      });

      assert.include(Option.getOrThrow(forOwner.message), 'The address of the page is missing');
      assert.include(Option.getOrThrow(forTrial.message), 'Not committed:\npage/new.ts');
      assert.strictEqual(forTrial.logText, '');
    });
  });
});
