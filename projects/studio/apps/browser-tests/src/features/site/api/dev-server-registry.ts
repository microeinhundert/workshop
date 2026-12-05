import { Array, Cause, Effect, FileSystem, Function, Number, Option, Path, pipe, Schema, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { runTool, TOOL_SHUTDOWN_GRACE } from '#src/shared/api/tool-run.ts';
import { repositoryPath } from '#src/shared/lib/package-paths.ts';

/**
 * The Vite configuration the dev server runs with, in this package, which also identifies its process: a recorded id
 * whose process shows anything else was reused by an unrelated process.
 */
export const OVERLAY_CONFIG = 'site-overlay.config.ts';

/**
 * What runs in the dev server's own process group before the server: it records the group (its own id, which `exec`
 * keeps for the server) and the id of the run that started it (the given owner, or else its parent, the run) in the
 * entry file, so a run killed without a chance to clean up still leaves the means to reap the server. The entry is
 * named by the port and the owner, so two runs on one port never write the same file, and is written to a temporary file
 * and moved into place, so a reader sees all of it or none. Arguments: the folder, the
 * owner, the port, then the command.
 */
const RECORDING_SCRIPT = `mkdir -p "$1" && printf '{"group":%s,"owner":%s}' "$$" "\${2:-$PPID}" > "$1/.$3.$$.tmp" && mv "$1/.$3.$$.tmp" "$1/$3-\${2:-$PPID}.json" && shift 3 && exec "$@"`;

/**
 * The name of an entry file: the port, then the owner after a dash.
 */
const ENTRY_NAME = /^(\d+)(?:-\d+)?\.json$/u;

/**
 * The name of the temporary file an entry is written to: the port, then the id of the writing shell.
 */
const TEMPORARY_NAME = /^\.\d+\.(\d+)\.tmp$/u;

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
 * Where the entry of the dev server a run (`owner`) started on a port is written.
 */
interface OwnedEntryLocation extends EntryLocation {
  readonly owner: number;
}

/**
 * The path of the entry of the dev server a run started on a port: named by both, so a run that fails to start on a port
 * another run is about to take never writes or removes the other's file.
 */
export const entryFile = ({ folder, owner, port }: OwnedEntryLocation) => {
  return Path.Path.use((path) => {
    return Effect.succeed(path.join(folder, `${port}-${owner}.json`));
  });
};

/**
 * The port an entry's file name (`<port>-<owner>.json`, or the older `<port>.json`) names, or nothing for another name.
 */
const portOfEntry = (name: string) => {
  return pipe(name, String.match(ENTRY_NAME), Option.flatMap(Array.get(1)), Option.flatMap(Number.parse));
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
  const ps = ChildProcess.make('ps', ['-ww', '-eo', 'pgid=,args='], {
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
 * is stopped by then, so what stays belongs to a run that was killed before it could. A file already gone is fine; any
 * other failure is logged, since a finalizer may not fail.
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
 * Whether a command line is the dev server of this package on `port`: its overlay configuration and its `--port`. A
 * group id that was recycled for another run's dev server (on another port) is not the entry's.
 */
const isDevServerOn = (port: number) => {
  const argument = ` --port ${port} `;

  return (line: string) => {
    return String.includes(line, OVERLAY_CONFIG) && String.includes(`${line} `, argument);
  };
};

/**
 * What tells a group's members apart: the port the entry's dev server listens on and the `node_modules` folder the
 * workerd of this repository runs from.
 */
interface GroupIdentity {
  readonly modules: string;
  readonly port: number;
}

/**
 * Whether a command line (`<group> <program> <arguments>`) is a workerd of this repository: its program is a file named
 * `workerd` under the repository's `node_modules`, where the Site's dev server finds it. A `workerd` from elsewhere is
 * not, so a recycled group id that holds another tool's workerd is never taken for ours.
 */
const isOwnWorkerd = (modules: string) => {
  const prefix = `${modules}/`;

  return (line: string) => {
    const program = pipe(line, String.split(' '), Array.get(1), Option.getOrElse(Function.constant('')));

    return String.startsWith(program, prefix) && String.endsWith(program, '/workerd');
  };
};

/**
 * Whether every member of a group is a workerd of this repository, and there is one: what the group of a dead run is
 * left with when its `vp dev` leader exited and its workerd did not. Nothing else holds such a group, so killing it
 * takes no process of another tool.
 */
const holdsOnlyOwnWorkerd = (modules: string, commands: readonly string[]) => {
  return Array.isReadonlyArrayNonEmpty(commands) && Array.every(commands, isOwnWorkerd(modules));
};

/**
 * Kills the group when one of its members is the dev server of this package on the entry's port, or when all of its
 * members are this repository's workerd (the dev server is gone and its workerd outlived it). Any other member makes it
 * foreign.
 */
const reapMembers = Effect.fnUntraced(function* (group: number, { modules, port }: GroupIdentity, commands: Option.Option<readonly string[]>): Effect.fn.Return<GroupOutcome, never, ChildProcessSpawner.ChildProcessSpawner> {
  if (Option.isNone(commands)) {
    return 'unknown';
  }

  if (!Array.some(commands.value, isDevServerOn(port)) && !holdsOnlyOwnWorkerd(modules, commands.value)) {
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
 * package, or when workerd of this repository is all that is left of it: the leader may be gone while workerd still
 * holds the group. A group with any other member, which a recycled id may name, is left alone.
 */
const reapGroup = Effect.fnUntraced(function* (group: number, identity: GroupIdentity): Effect.fn.Return<GroupOutcome, never, ChildProcessSpawner.ChildProcessSpawner> {
  if (!(yield* isRunning(-group))) {
    return 'gone';
  }

  const commands = yield* commandsOf(group);

  return yield* reapMembers(group, identity, commands);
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
 * file that vanished is nothing to reap, and one whose name holds no port is left. Returns the group when it was killed.
 */
const reapFile = Effect.fnUntraced(function* (file: string, port: Option.Option<number>, modules: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const entry = yield* readEntry(file);

  if (Option.isNone(entry) || Option.isNone(port) || (yield* isRunning(entry.value.owner))) {
    return Option.none<number>();
  }

  const outcome = yield* reapGroup(entry.value.group, {
    modules,
    port: port.value,
  });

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
 * Reaps one file of the sweep; a failure or defect of its own (a folder or an unreadable file under its name) is logged as
 * `dev_server_reap_failed` and leaves the file, so the sweep goes on with the others.
 */
const reapFileQuietly = (folder: string, name: string, modules: string) => {
  return Path.Path.use((path) => {
    const file = path.join(folder, name);

    return reapFile(file, portOfEntry(name), modules).pipe(
      Effect.tapCause((cause) => {
        return Effect.logWarning('dev_server_reap_failed').pipe(
          Effect.annotateLogs({
            file,
            reason: Cause.pretty(cause),
          }),
        );
      }),
      Effect.orElseSucceed(Option.none<number>),
      Effect.catchDefect(Function.constant(Effect.succeed(Option.none<number>()))),
    );
  });
};

/**
 * Removes a temporary file an entry was being written to when the writer is gone: a shell killed between writing and
 * moving it leaves one. The file of a writer that runs, or whose state is unknown, stays.
 */
const removeStaleTemporary = Effect.fnUntraced(
  function* (folder: string, name: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const writer = pipe(name, String.match(TEMPORARY_NAME), Option.flatMap(Array.get(1)), Option.flatMap(Number.parse));

    if (Option.isNone(writer) || (yield* isRunning(writer.value))) {
      return;
    }

    yield* fileSystem.remove(path.join(folder, name), {
      force: true,
    });
  },
  (effect, folder, name) => {
    return effect.pipe(
      Effect.tapCause((cause) => {
        return Effect.logWarning('dev_server_temporary_removal_failed').pipe(
          Effect.annotateLogs({
            file: `${folder}/${name}`,
            reason: Cause.pretty(cause),
          }),
        );
      }),
      Effect.ignore,
      Effect.catchDefect(Function.constant(Effect.void)),
    );
  },
);

/**
 * Kills the dev servers a previous run left behind, which a handler cannot do for a run killed by SIGKILL: every entry of
 * a run that is gone is removed, and its process group is killed when it still runs a dev server of this package on the
 * entry's port or holds only this repository's workerd (`modulesFolder`, by default the repository's `node_modules`, is where it runs from). Entries of a run that is alive (another `serve` or test run beside this one) are left alone, and the
 * temporary files of writers that are gone are removed. Returns the groups killed.
 */
export const reapLeftoverDevServers = Effect.fn('reapLeftoverDevServers')(function* (folder: string, modulesFolder?: string) {
  const checkout = yield* repositoryPath;
  const modules = modulesFolder ?? `${checkout}/node_modules`;

  const fileSystem = yield* FileSystem.FileSystem;
  const present = yield* fileSystem.exists(folder);
  const listed = present ? yield* fileSystem.readDirectory(folder) : [];

  yield* Effect.forEach(
    Array.filter(listed, String.endsWith('.tmp')),
    (name) => {
      return removeStaleTemporary(folder, name);
    },
    {
      concurrency: 1,
    },
  );

  const reaped = yield* Effect.forEach(
    Array.filter(listed, String.endsWith('.json')),
    (name) => {
      return reapFileQuietly(folder, name, modules);
    },
    {
      concurrency: 1,
    },
  );

  return Array.getSomes(reaped);
});
