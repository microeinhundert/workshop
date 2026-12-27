import { homedir, hostname, userInfo } from 'node:os';

import { PROCESS_GRACE, runTool } from '@microeinhundert/effect-kit';
import { Duration, Effect, Function, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import type { PrivateNames } from '#src/features/reports/model/private-names.ts';

/**
 * How long the Mac may take to say a name, which holds up the start of the Launcher: it takes a hundredth of it.
 */
const ANSWER_LIMIT = Duration.seconds(1);

/**
 * The name a program of the Mac prints. Where there is none, as on another system, or it does not answer in time, the
 * name is not known.
 */
const printedName = Effect.fnUntraced(
  function* (program: string, options: readonly string[]) {
    const command = ChildProcess.make(program, options, {
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    });

    const { exitCode, stdout } = yield* runTool(program, command, ANSWER_LIMIT);

    if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
      return '';
    }

    return String.trim(stdout);
  },
  Effect.orElseSucceed(Function.constant('')),
);

/**
 * The name the person signs in with. A person without an account of their own, whom the system then refuses to name,
 * has none.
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
