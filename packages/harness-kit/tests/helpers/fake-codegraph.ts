import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Path, String } from 'effect';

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
 * A temporary repository root, removed with the scope, whose `node_modules/.bin/codegraph` is the given script.
 */
const rootWithCodeGraph = Effect.fnUntraced(function* (codegraph: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    [CODEGRAPH_BIN]: codegraph,
  });

  yield* fileSystem.chmod(path.join(root, CODEGRAPH_BIN), 0o755);

  return root;
});

/**
 * A temporary repository root, removed with the scope, whose `node_modules/.bin/codegraph` is a stand-in that ends
 * as given.
 */
export const fakeCodeGraphRoot = (run: FakeCodeGraphRun) => {
  return rootWithCodeGraph(script(run));
};

/**
 * A temporary repository root, removed with the scope, whose stand-in `codegraph` never ends on its own.
 */
export const hangingCodeGraphRoot = rootWithCodeGraph('#!/bin/sh\nexec sleep 600\n');

/**
 * A temporary repository root, removed with the scope, whose stand-in `codegraph` prints a line and is then killed
 * by `SIGKILL`. The shell's `echo` writes before `kill` runs, so the line is never lost.
 */
export const signalledCodeGraphRoot = rootWithCodeGraph("#!/bin/sh\necho 'Indexing'\nkill -KILL $$\n");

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
