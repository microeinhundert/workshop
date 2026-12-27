import { Array, Effect, HashMap, Option, Order, Ref, Tuple } from 'effect';

import { KeepAwakeProcesses } from '#src/features/power/api/keep-awake-processes.ts';
import type { KeepAwakeCommand } from '#src/features/power/model/keep-awake-options.ts';
import { commandLineOf, type ProcessInfo } from '#src/features/power/model/keep-awake.ts';

/**
 * A stand-in process table: what runs under each PID, the PID the next process gets, and the programs installed.
 */
export interface ProcessTable {
  readonly installed: readonly string[];
  readonly nextPid: number;
  readonly running: HashMap.HashMap<number, ProcessInfo>;
}

/**
 * The first PID the stand-in table hands out.
 */
const FIRST_PID = 100;

/**
 * Starts a command in the table: none when its program is not installed, else its PID and a start time unique to it.
 */
const startIn = (current: ProcessTable, command: KeepAwakeCommand) => {
  if (!Array.contains(current.installed, command[0])) {
    return Tuple.make(Option.none(), current);
  }

  const pid = current.nextPid;

  const info = {
    commandLine: commandLineOf(command),
    started: `started ${pid}`,
  };

  const started = {
    pid,
    started: info.started,
  };

  return Tuple.make(Option.some(started), {
    ...current,
    nextPid: pid + 1,
    running: HashMap.set(current.running, pid, info),
  });
};

/**
 * The given table without the process with the given PID.
 */
const withoutPid = (pid: number) => {
  return (current: ProcessTable) => {
    return {
      ...current,
      running: HashMap.remove(current.running, pid),
    };
  };
};

/**
 * A stand-in for the machine's processes, in a process table no real process is in, so no test holds the machine
 * awake. Only the programs given are installed.
 */
export const standInProcesses = Effect.fnUntraced(function* (installed: readonly string[]) {
  const table = yield* Ref.make<ProcessTable>({
    installed,
    nextPid: FIRST_PID,
    running: HashMap.empty(),
  });

  const processes = KeepAwakeProcesses.of({
    inspect: (pid) => {
      return Effect.map(Ref.get(table), (current) => {
        return HashMap.get(current.running, pid);
      });
    },
    start: (command) => {
      return Ref.modify(table, (current) => {
        return startIn(current, command);
      });
    },
    stop: (pid) => {
      return Ref.update(table, withoutPid(pid));
    },
  });

  return {
    processes,
    table,
  };
});

/**
 * The command lines running in the stand-in table, by PID, in the order of their PIDs.
 */
export const runningCommands = (table: Ref.Ref<ProcessTable>) => {
  return Effect.map(Ref.get(table), (current) => {
    const entries = HashMap.toEntries(
      HashMap.map(current.running, (info) => {
        return info.commandLine;
      }),
    );

    return Array.sortWith(
      entries,
      (entry) => {
        return entry[0];
      },
      Order.Number,
    );
  });
};

/**
 * Ends the process with the given PID, as one that ends by its own time limit, and hands the PID to another program
 * with the given command line, if one is given.
 */
export const reusePid = (table: Ref.Ref<ProcessTable>, pid: number, commandLine: Option.Option<string>) => {
  return Ref.update(table, (current) => {
    return Option.match(commandLine, {
      onNone: () => {
        return withoutPid(pid)(current);
      },
      onSome: (line) => {
        return {
          ...current,
          running: HashMap.set(current.running, pid, {
            commandLine: line,
            started: `reused ${pid}`,
          }),
        };
      },
    });
  });
};
