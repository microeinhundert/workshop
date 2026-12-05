import { Array, Duration, Effect, FileSystem, Function, Option, Path, Schema, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { runTool } from '#src/shared/api/tool-run.ts';

/**
 * The Vite configuration the dev server runs with, in this package, which also identifies its process: a recorded id
 * whose process shows anything else was reused by an unrelated process.
 */
export const OVERLAY_CONFIG = 'site-overlay.config.ts';

/**
 * How long `ps` and `kill` may take to stop when the run is interrupted before they are killed.
 */
const TOOL_SHUTDOWN_GRACE = Duration.seconds(2);

/**
 * What runs in the dev server's own process group before the server: it records the group (its own id, which `exec`
 * keeps for the server) and the id of the run that started it (the given owner, or else its parent, the run) in the
 * entry file, so a run killed without a chance to clean up still leaves the means to reap the server. Arguments: the
 * folder, the owner, the port, then the command.
 */
const RECORDING_SCRIPT = `mkdir -p "$1" && printf '{"group":%s,"owner":%s}' "$$" "\${2:-$PPID}" > "$1/$3.json" && shift 3 && exec "$@"`;

/**
 * What one dev server's entry holds: its process group (the id of the process that leads it) and the id of the run that
 * started it.
 */
export const DevServerEntrySchema = Schema.fromJsonString(
  Schema.Struct({
    group: Schema.Int,
    owner: Schema.Int,
  }),
);

/**
 * Reads an entry's text, or nothing for a file that is not one.
 */
const decodeEntry = Schema.decodeUnknownOption(DevServerEntrySchema);

/**
 * Where a dev server's entry on a port is written.
 */
interface EntryLocation {
  readonly folder: string;
  readonly port: number;
}

/**
 * The path of the entry of the dev server a run started on a port.
 */
export const entryFile = ({ folder, port }: EntryLocation) => {
  return Path.Path.use((path) => {
    return Effect.succeed(path.join(folder, `${port}.json`));
  });
};

/**
 * The arguments of the shell that runs `command` as the dev server of a run: it writes the entry, then becomes the
 * command. The owner is the run that starts it, which is the shell's parent; a test names another.
 */
export const recordedCommand = (location: EntryLocation, command: readonly string[], owner = '') => {
  return ['-c', RECORDING_SCRIPT, 'sh', location.folder, owner, `${location.port}`, ...command];
};

/**
 * Runs `kill` and tells whether it succeeded. A negative target is a process group.
 */
const kill = (signal: string, target: number) => {
  const command = ChildProcess.make('kill', [signal, '--', `${target}`], {
    forceKillAfter: TOOL_SHUTDOWN_GRACE,
    stdin: 'ignore',
  });

  return runTool('kill', command).pipe(
    Effect.map((run) => {
      return run.exitCode === ChildProcessSpawner.ExitCode(0);
    }),
    Effect.orElseSucceed(Function.constFalse),
  );
};

/**
 * Whether a process (or, given a negative id, a process group) exists.
 */
export const isRunning = (id: number) => {
  return kill('-0', id);
};

/**
 * The command line of a process, or an empty text when there is none or `ps` cannot be run.
 */
const commandOf = (pid: number) => {
  const ps = ChildProcess.make('ps', ['-o', 'command=', '-p', `${pid}`], {
    forceKillAfter: TOOL_SHUTDOWN_GRACE,
    stdin: 'ignore',
  });

  return runTool('ps', ps).pipe(
    Effect.map((run) => {
      return run.stdout;
    }),
    Effect.orElseSucceed(Function.constant('')),
  );
};

/**
 * Removes a run's entry for the calling scope when it closes: the dev server is stopped by then, so what stays belongs
 * to a run that was killed before it could. A file already gone is fine; any other failure is logged, since a finalizer
 * may not fail.
 */
export const forgetDevServerOnClose = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* Effect.addFinalizer(() => {
    return fileSystem.remove(file).pipe(
      Effect.catchReason('PlatformError', 'NotFound', () => {
        return Effect.void;
      }),
      Effect.tapError((error) => {
        return Effect.logWarning('dev_server_entry_not_removed').pipe(
          Effect.annotateLogs({
            file,
            reason: error.message,
          }),
        );
      }),
      Effect.ignore,
    );
  });
});

/**
 * Kills a process group (the dev server and the workerd it started) when it still runs a dev server of this package,
 * and tells whether it did.
 */
const reapGroup = Effect.fnUntraced(function* (group: number) {
  if (!(yield* isRunning(-group))) {
    return false;
  }

  const command = yield* commandOf(group);

  return String.includes(command, OVERLAY_CONFIG) && (yield* kill('-KILL', -group));
});

/**
 * Reaps the entry of a file whose run is gone and removes the file; the entry of a run that is alive stays. Returns the
 * group when it was killed.
 */
const reapFile = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString(file);
  const entry = decodeEntry(text);

  if (Option.isSome(entry) && (yield* isRunning(entry.value.owner))) {
    return Option.none<number>();
  }

  const reaped = Option.isSome(entry) && (yield* reapGroup(entry.value.group));

  yield* fileSystem.remove(file, {
    force: true,
  });

  return Option.filter(
    Option.map(entry, ({ group }) => {
      return group;
    }),
    Function.constant(reaped),
  );
});

/**
 * Kills the dev servers a previous run left behind, which a handler cannot do for a run killed by SIGKILL: every entry of
 * a run that is gone is removed, and its process group is killed when it still runs a dev server of this package.
 * Entries of a run that is alive (another `serve` or test run beside this one) are left alone. Returns the groups killed.
 */
export const reapLeftoverDevServers = Effect.fn('reapLeftoverDevServers')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const present = yield* fileSystem.exists(folder);
  const names = present ? yield* fileSystem.readDirectory(folder) : [];

  const reaped = yield* Effect.forEach(
    names,
    (name) => {
      return reapFile(path.join(folder, name));
    },
    {
      concurrency: 1,
    },
  );

  return Array.getSomes(reaped);
});
