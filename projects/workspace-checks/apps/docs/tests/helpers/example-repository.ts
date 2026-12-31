import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { inRealTime } from '@microeinhundert/test-kit';
import { temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Array, Duration, Effect, FileSystem, Path, pipe, Record, String, Struct, Tuple } from 'effect';
import { ChildProcess } from 'effect/process';

import { referenceGeneration } from '#src/shared/lib/generated-pages.ts';

/**
 * The texts of an example's files, by path relative to the root of the repository they stand for.
 */
export type ExampleFiles = {
  readonly [Path in string]: string;
};

/**
 * The folder of the examples, relative to this module.
 */
const EXAMPLES = ['..', '..', 'examples'];

/**
 * What the name of an example's file ends in after the name it has in the repository, so that no tool of this
 * repository reads a file that is broken on purpose as one of its own.
 */
const EXAMPLE_SUFFIX = '.txt';

/**
 * The configuration's name at the root of a repository.
 */
const CONFIG_FILE = 'workspace-checks.config.ts';

/**
 * Where the pages say the example repository lies, in place of the temporary folder a test makes it in.
 */
const SHOWN_ROOT = '/work/acme';

/**
 * The milliseconds `explain` measured, which no two runs share.
 */
const MEASURED = /(?<=in )[\d.]+(?= ms)|(?<="millis": )[\d.]+/gu;

/**
 * How long a command may take before the test says so: half a second of work, on a machine under load.
 */
const COMMAND_LIMIT = Duration.seconds(30);

/**
 * How long a case may take that makes a git repository and starts one command: longer than
 * the command alone, so that the failure of one that hangs names it.
 */
export const COMMAND_TIMEOUT = Duration.toMillis(Duration.seconds(40));

/**
 * The manifest of the installed vite-plus the pins of the examples are read from.
 */
const VITE_PLUS_MANIFEST = '{ "dependencies": { "vite": "npm:@voidzero-dev/vite-plus-core@1.4.0", "vitest": "5.1.2" } }\n';

/**
 * The text of a file of `examples/`.
 */
export const exampleText = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(import.meta.dirname, ...EXAMPLES, file));
});

/**
 * The files of a folder of `examples/` as the repository holds them: each by its path below the folder without the
 * suffix. A file without the suffix is no part of the repository.
 */
export const exampleFiles = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const location = path.join(import.meta.dirname, ...EXAMPLES, folder);

  const names = yield* fileSystem.readDirectory(location, {
    recursive: true,
  });

  const files = yield* Effect.forEach(
    Array.filter(names, String.endsWith(EXAMPLE_SUFFIX)),
    (name) => {
      return Effect.map(exampleText(path.join(folder, name)), (text) => {
        return Tuple.make(pipe(name, String.slice(0, -EXAMPLE_SUFFIX.length)), text);
      });
    },
    {
      concurrency: 1,
    },
  );

  const tree: ExampleFiles = Record.fromEntries(files);

  return tree;
});

/**
 * The files with the configuration at the given path of `examples/` at their root.
 */
export const withConfig = Effect.fnUntraced(function* (files: ExampleFiles, config: string) {
  const text = yield* exampleText(config);

  return Record.set(files, CONFIG_FILE, text);
});

/**
 * Writes a file of the example repository without staging it, as an editor does.
 */
export const writeInRepository = Effect.fnUntraced(function* (root: string, file: string, text: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const target = path.join(root, file);

  yield* fileSystem.makeDirectory(path.dirname(target), {
    recursive: true,
  });
  yield* fileSystem.writeFileString(target, text);
});

/**
 * A git repository in a temporary folder with the given files staged, as a reader's repository holds them, in which
 * `@microeinhundert/workspace-checks` and vite-plus are installed.
 */
export const exampleRepository = Effect.fnUntraced(function* (files: ExampleFiles) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const kit = yield* referenceGeneration.folder;

  const root = yield* temporaryRepository(
    Struct.assign(
      {
        '.gitignore': 'node_modules\n',
        'node_modules/vite-plus/package.json': VITE_PLUS_MANIFEST,
      },
      files,
    ),
  );

  const scope = path.join(root, 'node_modules', '@microeinhundert');

  yield* fileSystem.makeDirectory(scope);
  yield* fileSystem.symlink(kit, path.join(scope, 'workspace-checks'));

  return root;
});

/**
 * The text of a file of the example repository.
 */
export const readInRepository = Effect.fnUntraced(function* (root: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(root, file));
});

/**
 * What the reader sees of a command: all it printed, its standard
 * error first, the standard output alone, and its exit code.
 */
export interface ExampleRun {
  readonly exitCode: number;
  readonly printed: string;
  readonly stdout: string;
}

/**
 * A command's output as the pages show it: the repository at {@link SHOWN_ROOT} and every measured time the same.
 */
const shown = (root: string, output: string): string => {
  return pipe(output, String.replaceAll(root, SHOWN_ROOT), String.replaceAll(MEASURED, '1.5'), String.replace(/^\n+/u, ''));
};

/**
 * Runs Node.js in the repository.
 */
const runInRepository = Effect.fnUntraced(function* (root: string, args: readonly string[]) {
  const run = yield* runProcess(
    ChildProcess.make('node', args, {
      cwd: root,
      env: {
        // Vite+ and CI set the first two: Node.js warns where a colour is both forced and refused, and
        // the launcher would run the source instead of the build.
        FORCE_COLOR: undefined,
        MICROEINHUNDERT_SOURCE: undefined,
        NO_COLOR: '1',
        NODE_V8_COVERAGE: undefined,
      },
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(inRealTime(`node ${Array.join(args, ' ')}`, COMMAND_LIMIT));

  const answered: ExampleRun = {
    exitCode: run.exitCode,
    printed: shown(root, String.concat(run.stderr, run.stdout)),
    stdout: shown(root, run.stdout),
  };

  return answered;
});

/**
 * Runs `workspace-checks` with the given arguments in the repository, as a reader does after the install.
 */
export const runExample = Effect.fnUntraced(function* (root: string, args: readonly string[]) {
  const path = yield* Path.Path;
  const kit = yield* referenceGeneration.folder;

  return yield* runInRepository(root, [path.join(kit, 'bin', 'workspace-checks.mjs'), ...args]);
});

/**
 * Runs a program the reader writes, a module at the root of the repository.
 */
export const runProgram = (root: string, file: string) => {
  return runInRepository(root, [file]);
};
