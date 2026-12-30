import { homedir, hostname, userInfo } from 'node:os';

import { PROCESS_GRACE, runTool } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, Function, Match, Option, pipe, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import type { PrivateNames } from '#src/features/reports/model/private-names.ts';

/**
 * How long the system may take to say a name, which holds up the start of the Launcher:
 * it takes a hundredth of it. A program that has not said it by then is ended at once.
 */
const ANSWER_LIMIT = Duration.seconds(1);

/**
 * What a program of the system prints, which holds a name. Where there is none, it is empty. Where the program
 * cannot be run, or does not answer in time, it is too, and the log says so, since a report may then hold it.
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
 * Where a system keeps the two names Node does not tell: the one the
 * computer shows, and the whole one of the person who signs in as given.
 */
interface NameSource {
  readonly computer: Effect.Effect<string, never, ChildProcessSpawner.ChildProcessSpawner>;
  readonly personOf: (user: string) => Effect.Effect<string, never, ChildProcessSpawner.ChildProcessSpawner>;
}

/**
 * The names as macOS keeps them.
 */
const MAC_NAMES: NameSource = {
  computer: printedName('/usr/sbin/scutil', ['--get', 'ComputerName']),
  personOf: (user) => {
    return printedName('/usr/bin/id', ['-F', user]);
  },
};

/**
 * The whole name in an account's line of the user database, such as
 * `ada:x:1000:1000:Ada Lovelace,Room 1,,:/home/ada:/bin/bash`: the first part of the
 * fifth field, whose others are a room and telephone numbers.
 */
const wholeNameIn = (account: string) => {
  return pipe(
    String.split(account, ':'),
    Array.get(4),
    Option.map((details) => {
      return Array.headNonEmpty(String.split(details, ','));
    }),
    Option.getOrElse(Function.constant('')),
  );
};

/**
 * The names as a Linux with systemd keeps them.
 */
const LINUX_NAMES: NameSource = {
  computer: printedName('/usr/bin/hostnamectl', ['--pretty']),
  personOf: (user) => {
    return Effect.map(printedName('/usr/bin/getent', ['passwd', user]), wholeNameIn);
  },
};

/**
 * Where the system with Node's name for it keeps the names.
 */
const nameSourceOf = (system: string) => {
  return Match.value(system).pipe(Match.when('linux', Function.constant(LINUX_NAMES)), Match.orElse(Function.constant(MAC_NAMES)));
};

/**
 * What says whose machine this is, on the system with Node's name for it.
 */
export const machineOn = Effect.fnUntraced(function* (system: string): Effect.fn.Return<PrivateNames, never, ChildProcessSpawner.ChildProcessSpawner> {
  const names = nameSourceOf(system);
  const user = yield* accountName;

  const { computer, person } = yield* Effect.all(
    {
      computer: names.computer,
      person: names.personOf(user),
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
