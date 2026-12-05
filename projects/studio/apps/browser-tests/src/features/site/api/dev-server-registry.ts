import { Array, Duration, Effect, FileSystem, Function, Number, Option, Path, Schema, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { runTool } from '#src/shared/api/tool-run.ts';
import { ToolFailed } from '#src/shared/model/tool-failures.ts';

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
 * entry file, so a run killed without a chance to clean up still leaves the means to reap the server. The entry is
 * written to a temporary file and moved into place, so a reader sees all of it or none. Arguments: the folder, the
 * owner, the port, then the command.
 */
const RECORDING_SCRIPT = `mkdir -p "$1" && printf '{"group":%s,"owner":%s}' "$$" "\${2:-$PPID}" > "$1/.$3.$$.tmp" && mv "$1/.$3.$$.tmp" "$1/$3.json" && shift 3 && exec "$@"`;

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
 * What `kill` printed and how it ended.
 */
interface SignalRun {
  readonly exitCode: ChildProcessSpawner.ExitCode;
  readonly output: string;
}

/**
 * Whether a failed `kill -0` says the process does not exist. Only "No such process" does: any other failure (no
 * permission, no tool) leaves the process possibly alive, and a live owner's server must not be reaped.
 */
export const processIsGone = ({ exitCode, output }: SignalRun) => {
  return exitCode !== ChildProcessSpawner.ExitCode(0) && String.includes(output, 'No such process');
};

/**
 * The id of this process, which a shell it starts reads as its parent (`$PPID`): the id an entry names as its owner.
 */
export const ownProcessId = Effect.fn('ownProcessId')(function* () {
  const command = ChildProcess.make('sh', ['-c', 'echo $PPID'], {
    forceKillAfter: TOOL_SHUTDOWN_GRACE,
    stdin: 'ignore',
  });

  const run = yield* runTool('sh', command);
  const id = Number.parse(String.trim(run.stdout));

  if (Option.isNone(id)) {
    return yield* ToolFailed.make({
      message: 'Could not read the id of this process.',
      output: run.output,
    });
  }

  return id.value;
});

/**
 * Runs `kill`, in the C locale so its message is the one `processIsGone` reads. A negative target is a process group.
 */
const signal = (name: string, target: number) => {
  const command = ChildProcess.make('kill', [name, '--', `${target}`], {
    env: {
      LC_ALL: 'C',
    },
    extendEnv: true,
    forceKillAfter: TOOL_SHUTDOWN_GRACE,
    stdin: 'ignore',
  });

  return runTool('kill', command);
};

/**
 * Kills a process group and tells whether `kill` succeeded.
 */
const killGroup = (group: number) => {
  return signal('-KILL', -group).pipe(
    Effect.map((run) => {
      return run.exitCode === ChildProcessSpawner.ExitCode(0);
    }),
    Effect.orElseSucceed(Function.constFalse),
  );
};

/**
 * Whether a process (or, given a negative id, a process group) exists. Fails closed: anything but "No such process",
 * including `kill` not running, counts as alive.
 */
export const isRunning = (id: number) => {
  return signal('-0', id).pipe(
    Effect.map((run) => {
      return !processIsGone(run);
    }),
    Effect.orElseSucceed(Function.constTrue),
  );
};

/**
 * The command lines of the processes of a process group, or nothing when `ps` cannot be run.
 */
const commandsOf = (group: number) => {
  const ps = ChildProcess.make('ps', ['-eo', 'pgid=,args='], {
    forceKillAfter: TOOL_SHUTDOWN_GRACE,
    stdin: 'ignore',
  });

  const prefix = `${group} `;

  return runTool('ps', ps).pipe(
    Effect.map((run) => {
      const lines = Array.map(String.split(run.stdout, '\n'), String.trim);

      return Option.some(
        Array.filter(lines, (line) => {
          return String.startsWith(line, prefix);
        }),
      );
    }),
    Effect.orElseSucceed(Option.none<readonly string[]>),
  );
};

/**
 * Removes the entry at `file` when it names `owner` as its run: a run that failed to start on a port a live run holds
 * must not delete that run's entry. An entry that does not decode is left as it is.
 */
const removeOwnedEntry = Effect.fnUntraced(function* (fileSystem: FileSystem.FileSystem, file: string, owner: number) {
  const text = yield* fileSystem.readFileString(file);
  const entry = decodeEntry(text);

  if (Option.isSome(entry) && entry.value.owner === owner) {
    yield* fileSystem.remove(file, {
      force: true,
    });
  }
});

/**
 * Removes a run's entry for the calling scope when it closes, when the entry is the run's own (`owner`): the dev server
 * is stopped by then, so what stays belongs to a run that was killed before it could. A file already gone is fine; any other failure is logged, since a finalizer
 * may not fail.
 */
export const forgetDevServerOnClose = Effect.fnUntraced(function* (file: string, owner: number) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* Effect.addFinalizer(() => {
    return removeOwnedEntry(fileSystem, file, owner).pipe(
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
      Effect.catchDefect(Function.constant(Effect.void)),
    );
  });
});

/**
 * What became of the process group an entry names: no longer there, killed, not a dev server of this package (its id was
 * reused), or still there for a reason `kill` or `ps` hides.
 */
type GroupOutcome = 'foreign' | 'gone' | 'killed' | 'unknown';

/**
 * Kills the group when one of the commands is a dev server of this package.
 */
const reapMembers = Effect.fnUntraced(function* (group: number, commands: Option.Option<readonly string[]>): Effect.fn.Return<GroupOutcome, never, ChildProcessSpawner.ChildProcessSpawner> {
  if (Option.isNone(commands)) {
    return 'unknown';
  }

  if (!Array.some(commands.value, String.includes(OVERLAY_CONFIG))) {
    return 'foreign';
  }

  const killed = yield* killGroup(group);

  if (!killed) {
    return 'unknown';
  }

  return 'killed';
});

/**
 * Kills a process group (the dev server and the workerd it started) when any of its members runs a dev server of this
 * package: the leader may be gone while workerd still holds the group.
 */
const reapGroup = Effect.fnUntraced(function* (group: number): Effect.fn.Return<GroupOutcome, never, ChildProcessSpawner.ChildProcessSpawner> {
  if (!(yield* isRunning(-group))) {
    return 'gone';
  }

  const commands = yield* commandsOf(group);

  return yield* reapMembers(group, commands);
});

/**
 * Reads an entry file, or nothing when it vanished since the folder was listed or does not decode.
 */
const readEntry = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString(file).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));

  return Option.flatMap(text, decodeEntry);
});

/**
 * Reaps the entry of a file whose run is gone and removes the file once its group is gone; the entry of a run that is
 * alive stays, and so does one that does not decode (a run may be writing it) or whose group could not be settled. A
 * file that vanished is nothing to reap. Returns the group when it was killed.
 */
const reapFile = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const entry = yield* readEntry(file);

  if (Option.isNone(entry) || (yield* isRunning(entry.value.owner))) {
    return Option.none<number>();
  }

  const outcome = yield* reapGroup(entry.value.group);

  if (outcome !== 'unknown') {
    yield* fileSystem.remove(file, {
      force: true,
    });
  }

  if (outcome !== 'killed') {
    return Option.none<number>();
  }

  return Option.some(entry.value.group);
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
  const names = Array.filter(present ? yield* fileSystem.readDirectory(folder) : [], String.endsWith('.json'));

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
