import { unindent } from '@microeinhundert/effect-kit';
import { type FileTree, temporaryDirectory, writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Cause, Duration, Effect, FileSystem, Function, Path, pipe, Schedule, String } from 'effect';
import { TestClock } from 'effect/testing';

import { INDEX_FILE } from '#src/features/codegraph/model/codegraph-build.ts';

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
 * A shell script that records its arguments next to the repository root, prints the given line and exits with the
 * given code.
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
 * A temporary repository root, removed with the scope, whose `node_modules/.bin/codegraph` is the given script, with
 * the given further files.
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
 * A temporary repository root with a CodeGraph index, removed with the scope, whose `node_modules/.bin/codegraph` is a
 * stand-in that ends as given.
 */
export const fakeCodeGraphRoot = (run: FakeCodeGraphRun) => {
  return rootWithCodeGraph(script(run), INDEXED);
};

/**
 * A temporary git checkout on `main` with a CodeGraph index, removed with the scope, whose `node_modules/.bin/codegraph`
 * is a stand-in that ends as given.
 */
export const fakeCodeGraphCheckout = (run: FakeCodeGraphRun) => {
  return rootWithCodeGraph(script(run), {
    ...INDEXED,
    '.git/HEAD': 'ref: refs/heads/main\n',
    'transcript.jsonl': '',
  });
};

/**
 * A temporary repository root, removed with the scope, whose stand-in `codegraph` never ends on its own.
 */
export const hangingCodeGraphRoot = rootWithCodeGraph('#!/bin/sh\nexec sleep 600\n', INDEXED);

/**
 * A temporary git checkout on `main` with a CodeGraph index, removed with the scope, whose stand-in `codegraph` never
 * ends on its own.
 */
export const hangingCodeGraphCheckout = rootWithCodeGraph('#!/bin/sh\nexec sleep 600\n', {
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
const RECORDED_BUILDS = 'codegraph-builds';

/**
 * The file whose creation lets the stand-in's build end, relative to the checkout's root.
 */
const RELEASE_FILE = 'release-build';

/**
 * A stand-in `codegraph` for a checkout without an index. `init` appends its arguments to {@link RECORDED_BUILDS},
 * prints a line and waits until {@link RELEASE_FILE} exists, for at most 20 seconds, so a build a test leaves behind
 * ends by itself; once released, it writes the index file and exits with the given code. Every other command syncs as
 * the stand-in of {@link fakeCodeGraphRoot} does.
 */
const buildingScript = (exitCode: number) => {
  return unindent`
    #!/bin/sh
    root="$(dirname "$0")/../.."
    if [ "$1" = init ]; then
      echo "$@" >> "$root/${RECORDED_BUILDS}"
      echo 'Indexing'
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
 * Where the kit's background build writes its logs, relative to the checkout's root.
 */
export const BUILD_LOGS = '.git/harness-kit';

/**
 * The text of every log in `folder`; none while the folder or a log is missing, since a build may not have written it yet.
 */
const logTexts = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const names = yield* fileSystem.readDirectory(folder).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed(Array.empty<string>());
    }),
  );

  return yield* Effect.forEach(
    names,
    (name) => {
      return fileSystem.readFileString(path.join(folder, name)).pipe(
        Effect.catchReason('PlatformError', 'NotFound', () => {
          return Effect.succeed('');
        }),
      );
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * Waits, on the real clock, until a build started in the checkout at `root` has ended: no build started, or a log in
 * `folder` holds the end line; looks every 50 milliseconds, for at most 10 seconds, and gives up quietly.
 */
const settledBuilds = (root: string, folder: string) => {
  /**
   * Whether no build started, or one ended.
   */
  const ended = Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const started = yield* fileSystem.exists(path.join(root, RECORDED_BUILDS));
    const texts = yield* logTexts(folder);

    return !started || Array.some(texts, String.includes('ended with exit code'));
  });

  return ended.pipe(
    Effect.filterOrFail(Function.identity),
    Effect.retry(
      Schedule.spaced(Duration.millis(50)).pipe(
        Schedule.upTo({
          duration: Duration.seconds(10),
        }),
      ),
    ),
    Effect.ignore,
    TestClock.withLive,
  );
};

/**
 * A temporary git checkout without a CodeGraph index, removed with the scope, whose stand-in `codegraph` builds one
 * once released ({@link releaseBuild}) and then exits with the given code. Before the scope removes the checkout, it
 * releases a build still waiting and waits for any build a test started to end, so the build's last writes into the
 * checkout never race the removal (#1169).
 */
export const unindexedCheckout = Effect.fnUntraced(function* (exitCode: number) {
  const path = yield* Path.Path;

  const root = yield* rootWithCodeGraph(buildingScript(exitCode), {
    '.git/HEAD': 'ref: refs/heads/main\n',
  });

  yield* Effect.addFinalizer(() => {
    return releaseBuild(root).pipe(Effect.ignore, Effect.andThen(settledBuilds(root, path.join(root, BUILD_LOGS))));
  });

  return root;
});

/**
 * How long a test waits for a build started in the background to record itself: far longer than a loaded machine takes
 * to start a process.
 */
const BUILD_WAIT = Duration.seconds(10);

/**
 * The arguments of every build the stand-in started in the given checkout, once it has started at least `count`: looks
 * every 50 milliseconds and fails after {@link BUILD_WAIT}.
 */
export const awaitRecordedBuilds = Effect.fn('awaitRecordedBuilds')(function* (root: string, count: number) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(root, RECORDED_BUILDS)).pipe(
    Effect.map((text) => {
      return pipe(text, String.trim, String.split('\n'));
    }),
    Effect.filterOrFail((builds) => {
      return builds.length >= count;
    }),
    Effect.retry(
      Schedule.spaced(Duration.millis(50)).pipe(
        Schedule.upTo({
          duration: BUILD_WAIT,
        }),
      ),
    ),
    Effect.mapError(() => {
      return new Cause.NoSuchElementError(`Fewer than ${count} builds of CodeGraph's index started in ${root} within ${Duration.format(BUILD_WAIT)}.`);
    }),
  );
});

/**
 * The text of the log of the first background build (generation 1) in the git checkout at the given root, once the build has ended: looks
 * every 50 milliseconds and fails after {@link BUILD_WAIT}.
 */
export const awaitEndedBuildLog = Effect.fn('awaitEndedBuildLog')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(root, '.git', 'harness-kit', 'codegraph-index.log.1')).pipe(
    Effect.filterOrFail(String.includes('ended with exit code')),
    Effect.retry(
      Schedule.spaced(Duration.millis(50)).pipe(
        Schedule.upTo({
          duration: BUILD_WAIT,
        }),
      ),
    ),
    Effect.mapError(() => {
      return new Cause.NoSuchElementError(`The build of CodeGraph's index in ${root} did not end within ${Duration.format(BUILD_WAIT)}.`);
    }),
  );
});
