import { forAtMost, unindent } from '@microeinhundert/effect-kit';
import { type FileTree, temporaryDirectory, untilWritten, writeFiles } from '@microeinhundert/test-kit';
import { Array, Cause, Duration, Effect, FileSystem, Function, Option, Path, pipe, Predicate, Schedule, String } from 'effect';
import { TestClock } from 'effect/testing';

import { endLine, generationOf, INDEX_FILE } from '#src/features/codegraph/model/codegraph-build.ts';

/**
 * How the stand-in `codegraph` command ends: the line it prints and its exit code.
 */
interface FakeCodeGraphRun {
  readonly exitCode: number;
  readonly output: string;
}

/**
 * The file the stand-in writes its arguments to, relative to the repository root.
 */
export const RECORDED_ARGUMENTS = 'codegraph-arguments';

/**
 * The stand-in's path relative to the repository root.
 */
const CODEGRAPH_BIN = 'node_modules/.bin/codegraph';

/**
 * A shell script that records its arguments next to the repository
 * root, prints the given line and exits with the given code.
 */
const script = ({ exitCode, output }: FakeCodeGraphRun) => {
  return `#!/bin/sh\necho "$@" > "$(dirname "$0")/../../${RECORDED_ARGUMENTS}"\necho '${output}'\nexit ${exitCode}\n`;
};

/**
 * The files of a repository root with a CodeGraph index.
 */
const INDEXED: FileTree = {
  [INDEX_FILE]: '',
};

/**
 * A temporary repository root, removed with the scope, whose
 * `node_modules/.bin/codegraph` is the given script, with the given further files.
 */
const rootWithCodeGraph = Effect.fnUntraced(function* (codegraph: string, files: FileTree) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    ...files,
    [CODEGRAPH_BIN]: codegraph,
  });

  yield* fileSystem.chmod(path.join(root, CODEGRAPH_BIN), 0o755);

  return root;
});

/**
 * A temporary repository root with a CodeGraph index, removed with the scope,
 * whose `node_modules/.bin/codegraph` is a stand-in that ends as given.
 */
export const fakeCodeGraphRoot = (run: FakeCodeGraphRun) => {
  return rootWithCodeGraph(script(run), INDEXED);
};

/**
 * A temporary git checkout on `main` with a CodeGraph index, removed with the scope, whose
 * `node_modules/.bin/codegraph` is a stand-in that ends as given.
 */
export const fakeCodeGraphCheckout = (run: FakeCodeGraphRun) => {
  return rootWithCodeGraph(script(run), {
    ...INDEXED,
    '.git/HEAD': 'ref: refs/heads/main\n',
    'transcript.jsonl': '',
  });
};

/**
 * The lock file CodeGraph's sync takes, relative to the repository root.
 */
export const LOCK_FILE = '.codegraph/codegraph.lock';

/**
 * The file the stand-in writes the arguments of `unlock` to, relative to the repository root.
 */
export const RECORDED_UNLOCK = 'codegraph-unlock-arguments';

/**
 * How the stand-in's `unlock` ends: `exits` with its exit code, `signalled` (killed by a signal
 * after it recorded its arguments, the lock still in place) or `unspawnable` (the first failed
 * sync takes the stand-in's execute bit away, so the process of `unlock` cannot be spawned).
 */
type UnlockEnd = 'exits' | 'signalled' | 'unspawnable';

/**
 * The shell line the stand-in runs where its `unlock` ends as `wanted`; none otherwise.
 */
const lineFor = (unlockEnd: UnlockEnd, wanted: UnlockEnd, line: string) => {
  if (unlockEnd !== wanted) {
    return '';
  }

  return line;
};

/**
 * A stand-in whose `sync` fails with CodeGraph's "locked by another process" report
 * while the lock file exists, and whose `unlock` records its arguments and removes
 * the lock file, as CodeGraph's does without asking whether the holder lives.
 */
const lockingScript = (unlockExitCode: number, relock: Option.Option<string>, unlockEnd: UnlockEnd = 'exits') => {
  const takeAgain = Option.match(relock, {
    onNone: Function.constant(''),
    onSome: (text) => {
      return `echo '${text}' > "$root/${LOCK_FILE}"`;
    },
  });

  return unindent`
    #!/bin/sh
    root="$(dirname "$0")/../.."
    if [ "$1" = unlock ]; then
      echo "$@" >> "$root/${RECORDED_UNLOCK}"
      ${lineFor(unlockEnd, 'signalled', 'kill -KILL $$')}
      rm -f "$root/${LOCK_FILE}"
      ${takeAgain}
      exit ${unlockExitCode}
    fi
    if [ -e "$root/${LOCK_FILE}" ]; then
      echo "Sync could not acquire the file lock: CodeGraph database is locked by another process (PID $(cut -d'|' -f1 "$root/${LOCK_FILE}")). If this is stale, run 'codegraph unlock'"
      ${lineFor(unlockEnd, 'unspawnable', 'chmod a-x "$0"')}
      exit 1
    fi
    echo "$@" > "$root/${RECORDED_ARGUMENTS}"
    echo 'Synced'
  `;
};

/**
 * A temporary repository root with a CodeGraph index whose stand-in
 * `codegraph` is `stand` and whose lock file holds `lock`.
 */
const lockedRootWith = (stand: string, lock: string) => {
  return rootWithCodeGraph(stand, {
    ...INDEXED,
    [LOCK_FILE]: lock,
  });
};

/**
 * A temporary repository root with a CodeGraph index, removed with the scope, whose lock file holds the
 * given text and whose stand-in `codegraph` turns a sync away while the lock file exists
 * ({@link lockingScript}), its `unlock` ending with the given exit code (0 when absent) after it removed the
 * lock file and appended its arguments to {@link RECORDED_UNLOCK}; given `relock`, another process takes the
 * lock again right after, as the CodeGraph MCP server may, so the retried sync is turned away once more.
 */
export const lockedCodeGraphRoot = (lock: string, unlockExitCode = 0, relock = Option.none<string>()) => {
  return lockedRootWith(lockingScript(unlockExitCode, relock), lock);
};

/**
 * A {@link lockedCodeGraphRoot} whose `unlock` ends as `unlockEnd` says, other than with an exit code.
 */
export const lockedCodeGraphRootUnlockEnding = (lock: string, unlockEnd: Exclude<UnlockEnd, 'exits'>) => {
  return lockedRootWith(lockingScript(0, Option.none(), unlockEnd), lock);
};

/**
 * A root whose sync is turned away by a lock whose path is a directory, which cannot be read as a file (EISDIR); its
 * stand-in is the {@link lockingScript}, so an `unlock` would be recorded in {@link RECORDED_UNLOCK}.
 */
export const unreadableLockCodeGraphRoot = Effect.fnUntraced(function* () {
  const root = yield* rootWithCodeGraph(lockingScript(0, Option.none()), INDEXED);

  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.makeDirectory(path.join(root, LOCK_FILE), {
    recursive: true,
  });

  return root;
});

/**
 * A temporary git checkout on `main`, a {@link lockedCodeGraphRoot} with the files of a checkout.
 */
export const lockedCodeGraphCheckout = (lock: string) => {
  return rootWithCodeGraph(lockingScript(0, Option.none()), {
    ...INDEXED,
    '.git/HEAD': 'ref: refs/heads/main\n',
    [LOCK_FILE]: lock,
    'transcript.jsonl': '',
  });
};

/**
 * A stand-in that records its arguments as {@link script} does and never ends on its own.
 */
const HANGING_SCRIPT = `#!/bin/sh\necho "$@" > "$(dirname "$0")/../../${RECORDED_ARGUMENTS}"\nexec sleep 600\n`;

/**
 * Waits until the stand-in `codegraph` in the given root runs, by the arguments it records first.
 */
export const codeGraphStarted = Effect.fnUntraced(function* (root: string) {
  const path = yield* Path.Path;

  yield* untilWritten(path.join(root, RECORDED_ARGUMENTS));
});

/**
 * A temporary repository root, removed with the scope, whose stand-in `codegraph` never ends on its own.
 */
export const hangingCodeGraphRoot = rootWithCodeGraph(HANGING_SCRIPT, INDEXED);

/**
 * A temporary git checkout on `main` with a CodeGraph index, removed
 * with the scope, whose stand-in `codegraph` never ends on its own.
 */
export const hangingCodeGraphCheckout = rootWithCodeGraph(HANGING_SCRIPT, {
  ...INDEXED,
  '.git/HEAD': 'ref: refs/heads/main\n',
  'transcript.jsonl': '',
});

/**
 * A temporary repository root, removed with the scope, whose stand-in `codegraph` prints a line and is then killed
 * by `SIGKILL`. The shell's `echo` writes before `kill` runs, so the line is never lost.
 */
export const signalledCodeGraphRoot = rootWithCodeGraph("#!/bin/sh\necho 'Indexing'\nkill -KILL $$\n", INDEXED);

/**
 * An empty temporary repository root, removed with the scope, with no CodeGraph installed.
 */
export const bareRoot = temporaryDirectory();

/**
 * The arguments the stand-in `codegraph` was run with in the given root.
 */
export const recordedArguments = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const recorded = yield* fileSystem.readFileString(path.join(root, RECORDED_ARGUMENTS));

  return String.trim(recorded);
});

/**
 * The file the stand-in building an index appends the arguments of each build to, relative to the checkout's root.
 */
export const RECORDED_BUILDS = 'codegraph-builds';

/**
 * The file whose creation lets the stand-in's build end, relative to the checkout's root.
 */
const RELEASE_FILE = 'release-build';

/**
 * The line the stand-in building an index prints first, which the kit writes into the
 * generation of the build log it started; a log a test writes itself does not hold it.
 */
const BUILDING_LINE = 'Indexing (stand-in)';

/**
 * A stand-in `codegraph` for a checkout without an index. `init` appends its arguments to
 * {@link RECORDED_BUILDS}, prints a line and waits until {@link RELEASE_FILE} exists, for at most 20
 * seconds, so a build a test leaves behind ends by itself; once released, it writes the index file and
 * exits with the given code. Every other command syncs as the stand-in of {@link fakeCodeGraphRoot} does.
 */
const buildingScript = (exitCode: number) => {
  return unindent`
    #!/bin/sh
    root="$(dirname "$0")/../.."
    if [ "$1" = init ]; then
      echo "$@" >> "$root/${RECORDED_BUILDS}"
      echo '${BUILDING_LINE}'
      waited=0
      while [ ! -f "$root/${RELEASE_FILE}" ] && [ "$waited" -lt 200 ]; do
        sleep 0.1
        waited=$((waited + 1))
      done
      [ -f "$root/${RELEASE_FILE}" ] || exit 1
      mkdir -p "$root/.codegraph"
      : > "$root/${INDEX_FILE}"
      exit ${exitCode}
    fi
    echo "$@" > "$root/${RECORDED_ARGUMENTS}"
    echo 'Synced'
  `;
};

/**
 * Lets the stand-in's build in the given checkout end.
 */
export const releaseBuild = (root: string) => {
  return writeFiles(root, {
    [RELEASE_FILE]: '',
  });
};

/**
 * How long a test waits for a build started in the background to record itself or end. Under the root `npm run check`,
 * which runs every package's tasks at once, starting the build took past 10 s (#1169); a wait returns as soon as its
 * condition holds, so only a build that never starts or ends costs the whole of it.
 */
const BUILD_WAIT = Duration.seconds(30);

/**
 * Whether every build of the stand-in that harness-kit started in the given git checkout has ended: each generation of
 * the build log that holds the stand-in's {@link BUILDING_LINE} also holds the end line the kit writes once the build's
 * process has exited. True where no build was started; a log a test wrote itself is not waited for.
 */
const buildsEnded = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = path.join(root, '.git', 'harness-kit');

  const names = yield* fileSystem.readDirectory(folder).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed(Array.empty<string>());
    }),
  );

  const logs = Array.filter(names, (name) => {
    return Option.isSome(generationOf(name));
  });

  // A log the kit removes as an older generation between the listing and the read counts as empty.
  const texts = yield* Effect.forEach(
    logs,
    (name) => {
      return fileSystem.readFileString(path.join(folder, name)).pipe(
        Effect.catchReason('PlatformError', 'NotFound', () => {
          return Effect.succeed(String.empty);
        }),
      );
    },
    {
      concurrency: 1,
    },
  );

  const started = Array.filter(texts, String.includes(BUILDING_LINE));

  return Array.every(started, String.includes(endLine('')));
});

/**
 * A temporary git checkout without a CodeGraph index, removed with the scope, whose stand-in
 * `codegraph` builds one once released ({@link releaseBuild}) and then exits with the given code.
 * The scope releases a build still waiting and waits, for at most {@link BUILD_WAIT} of real time,
 * until every build has ended, so no build writes into the checkout while it is removed; a wait that
 * runs out logs a warning. Its tests run under `it.effect`, whose TestClock the wait steps out of.
 */
export const unindexedCheckout = Effect.fnUntraced(function* (exitCode: number) {
  const root = yield* rootWithCodeGraph(buildingScript(exitCode), {
    '.git/HEAD': 'ref: refs/heads/main\n',
  });

  yield* Effect.addFinalizer(() => {
    const ended = buildsEnded(root).pipe(Effect.filterOrFail(Predicate.isTruthy), Effect.retry(Schedule.spaced(Duration.millis(50)).pipe(forAtMost(BUILD_WAIT))));

    // Live clock: the builds run in real processes, which end on real time, never on the test clock.
    return Effect.andThen(releaseBuild(root), TestClock.withLive(ended)).pipe(
      Effect.tapError(() => {
        return Effect.logWarning('stand_in_builds_not_ended').pipe(
          Effect.annotateLogs({
            root,
            waited: Duration.format(BUILD_WAIT),
          }),
        );
      }),
      Effect.ignore,
    );
  });

  return root;
});

/**
 * The arguments of every build the stand-in started in the given checkout, once it has recorded at least `count` whole
 * lines: looks every 50 milliseconds and fails after {@link BUILD_WAIT}.
 */
export const awaitRecordedBuilds = Effect.fn('awaitRecordedBuilds')(function* (root: string, count: number) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(root, RECORDED_BUILDS)).pipe(
    // Only whole lines: the shell creates the file before it writes the line it
    // appends, so a read in between sees an empty file or a line cut short (#1191).
    Effect.map((text) => {
      return pipe(text, String.split('\n'), Array.dropRight(1));
    }),
    Effect.filterOrFail((builds) => {
      return builds.length >= count;
    }),
    Effect.retry(Schedule.spaced(Duration.millis(50)).pipe(forAtMost(BUILD_WAIT))),
    Effect.mapError(() => {
      return new Cause.NoSuchElementError(`Fewer than ${count} builds of CodeGraph's index started in ${root} within ${Duration.format(BUILD_WAIT)}.`);
    }),
  );
});

/**
 * The text of the log of the first background build (generation 1) in the git checkout at the given root, once the
 * build has ended: looks every 50 milliseconds and fails after {@link BUILD_WAIT}.
 */
export const awaitEndedBuildLog = Effect.fn('awaitEndedBuildLog')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(root, '.git', 'harness-kit', 'codegraph-index.log.1')).pipe(
    Effect.filterOrFail(String.includes('ended with exit code')),
    Effect.retry(Schedule.spaced(Duration.millis(50)).pipe(forAtMost(BUILD_WAIT))),
    Effect.mapError(() => {
      return new Cause.NoSuchElementError(`The build of CodeGraph's index in ${root} did not end within ${Duration.format(BUILD_WAIT)}.`);
    }),
  );
});
