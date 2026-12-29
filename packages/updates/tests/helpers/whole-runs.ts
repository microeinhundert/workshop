import { assert } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, FileSystem, Option, Path, Schedule } from 'effect';
import { ChildProcess } from 'effect/process';

import { openedBuilds, type StandInPlaces } from '#tests/helpers/stand-in-apps.ts';

/**
 * How long a test may take that runs whole changes or moves, longer while other suites run beside it.
 */
export const WHOLE_RUN_TIMEOUT = Duration.toMillis(Duration.seconds(90));

/**
 * Runs a program of this folder as an app that ends once it has done what it does, and gives what it says of that in
 * the file `started`. It is told the folder of the test and what else a test says.
 */
export const ranOnce = Effect.fnUntraced(function* (name: string, { root }: StandInPlaces, told: { readonly [Name in string]: string }) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const program = ChildProcess.make('node', [path.join(import.meta.dirname, name)], {
    env: {
      ...told,
      EDITOR_ROOT: root,
    },
    extendEnv: true,
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });

  const run = yield* runProcess(program);

  assert.strictEqual(run.exitCode, 0, run.stderr);

  return yield* fileSystem.readFileString(path.join(root, 'started'));
});

/**
 * Waits until so many builds were opened, as a person sees it, and gives them.
 */
export const opensUpTo = (places: StandInPlaces, count: number) => {
  return openedBuilds(places).pipe(
    Effect.repeat({
      schedule: Schedule.spaced(Duration.millis(100)),
      until: (opened) => {
        return opened.length >= count;
      },
    }),
    Effect.timeoutOption(Duration.seconds(30)),
    Effect.map(Option.getOrElse(Array.empty<string>)),
  );
};
