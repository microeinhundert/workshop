import { homedir, hostname, userInfo } from 'node:os';

import { PROCESS_GRACE, runTool } from '@microeinhundert/effect-kit';
import { Duration, Effect, Function, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import type { PrivateNames } from '#src/features/reports/model/private-names.ts';

/**
 * How long the Mac may take to say a name, which holds up the start of the Launcher:
 * it takes a hundredth of it. A program that has not said it by then is ended at once.
 */
const ANSWER_LIMIT = Duration.seconds(1);

/**
 * The name a program of the Mac prints. Where there is none, the name is empty. Where the program cannot be run, as
 * on another system, or does not answer in time, it is too, and the log says so, since a report may then hold it.
 */
const printedName = Effect.fnUntraced(
  function* (program: string, options: readonly string[]) {
    const command = ChildProcess.make(program, options, {
      forceKillAfter: PROCESS_GRACE,
      killSignal: 'SIGKILL',
      stdin: 'ignore',
    });

    const { exitCode, stdout } = yield* runTool(program, command, ANSWER_LIMIT);

    if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
      return '';
    }

    return String.trim(stdout);
  },
  (name, program) => {
    return name.pipe(
      Effect.tapError(({ _tag }) => {
        return Effect.logWarning('reports_name_unknown').pipe(
          Effect.annotateLogs({
            program,
            reason: _tag,
          }),
        );
      }),
      Effect.orElseSucceed(Function.constant('')),
    );
  },
);

/**
 * The name the person signs in with. A person without an account
 * of their own, whom the system then refuses to name, has none.
 */
const accountName = Effect.try({
  catch: Function.constVoid,
  try: () => {
    return userInfo().username;
  },
}).pipe(Effect.orElseSucceed(Function.constant('')));

/**
 * What says whose machine this is.
 */
export const thisMachine: Effect.Effect<PrivateNames, never, ChildProcessSpawner.ChildProcessSpawner> = Effect.gen(function* () {
  const { computer, person, user } = yield* Effect.all(
    {
      computer: printedName('/usr/sbin/scutil', ['--get', 'ComputerName']),
      person: printedName('/usr/bin/id', ['-F']),
      user: accountName,
    },
    {
      concurrency: 'unbounded',
    },
  );

  return {
    computer,
    home: homedir(),
    machine: hostname(),
    person,
    user,
  };
});
