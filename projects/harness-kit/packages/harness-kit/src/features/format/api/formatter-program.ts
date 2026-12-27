import { PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import { Array, type Duration, Effect, Function, Option, Path } from 'effect';
import { ChildProcess } from 'effect/process';

import { isProgramPath } from '#src/features/format/model/formatter.ts';
import { modulePaths, type ProjectPackageManager } from '#src/features/package-manager/model/package-manager-layout.ts';
import { executableOnPath, firstExecutable } from '#src/shared/api/program-lookup.ts';
import { sessionVariable } from '#src/shared/lib/session-variable.ts';

/**
 * Where a formatter's program is: a path (`node_modules/.bin/prettier`) relative to the folder the Policy works in,
 * one below `node_modules/` looked up in each module folder of the project's package manager (`modulePaths`) when it is
 * known, or a name found in the first folder of `PATH` that holds it as an executable file; none when it is not
 * installed.
 */
export const findProgram = Effect.fn('findProgram')(function* (root: string, program: string, manager: Option.Option<ProjectPackageManager>) {
  const path = yield* Path.Path;

  if (!isProgramPath(program)) {
    const pathValue = yield* sessionVariable('PATH');

    return yield* executableOnPath(program, pathValue);
  }

  const relative = Option.match(manager, {
    onNone: () => {
      return [program];
    },
    onSome: (known) => {
      return modulePaths(known, program);
    },
  });

  return yield* firstExecutable(
    Array.map(relative, (file) => {
      return path.resolve(root, file);
    }),
  );
});

/**
 * The variables a formatter runs with beside the hook's own: the hook's `PATH`, as the configuration's environment
 * gives it.
 */
const formatterEnvironment = Effect.map(sessionVariable('PATH'), (variable): { readonly [Name in string]: string } => {
  return Option.match(variable, {
    onNone: Function.constant({}),
    onSome: (folders) => {
      return {
        PATH: folders,
      };
    },
  });
});

/**
 * Runs a formatter's command in the folder the Policy works in, with the hook's `PATH`, to its end or its deadline,
 * whichever comes first: `true` when it ended, `false` when it was stopped at the deadline. Its exit code is ignored,
 * as a formatter that cannot format the file leaves it as it was, and its output is not even piped, so a child it
 * leaves in the background cannot hold the run open past its exit. One that cannot be started fails with
 * `ProcessNotStarted`, one whose end cannot be observed with `ProcessLost`, one a signal ended with `ProcessSignalled`.
 */
export const runFormatter = Effect.fn('runFormatter')(function* (root: string, [program, ...args]: readonly [string, ...string[]], deadline: Duration.Duration) {
  const env = yield* formatterEnvironment;

  const command = ChildProcess.make(program, args, {
    cwd: root,
    env,
    extendEnv: true,
    forceKillAfter: PROCESS_GRACE,
    stderr: 'ignore',
    stdin: 'ignore',
    stdout: 'ignore',
  });

  return yield* runBoundedProcess(command, deadline).pipe(Effect.as(true), Effect.catchReason('ProcessUnfinished', 'ProcessTimedOut', Function.constant(Effect.succeed(false))), Effect.unwrapReason('ProcessUnfinished'));
});
