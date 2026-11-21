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
  const root = yield* fileSystem.makeTempDirectoryScoped();
  const bin = path.join(root, 'node_modules', '.bin');

  yield* fileSystem.makeDirectory(bin, {
    recursive: true,
  });

  yield* fileSystem.writeFileString(path.join(bin, 'codegraph'), codegraph, {
    mode: 0o755,
  });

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
 * An empty temporary repository root, removed with the scope, with no CodeGraph installed.
 */
export const bareRoot = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* fileSystem.makeTempDirectoryScoped();
});

/**
 * The arguments the stand-in `codegraph` was run with in the given root.
 */
export const recordedArguments = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const recorded = yield* fileSystem.readFileString(path.join(root, RECORDED_ARGUMENTS));

  return String.trim(recorded);
});
