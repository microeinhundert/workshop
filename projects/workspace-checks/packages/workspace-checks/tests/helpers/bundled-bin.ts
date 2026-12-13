import { inject } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, Path, Record, String, Struct } from 'effect';
import { ChildProcess } from 'effect/process';

import { type FileTree, type RepositoryExtras, temporaryRepository } from '#src/features/testing/lib/temporary-repository.ts';

/**
 * This package's folder, relative to this module: the bin a test runs, and what a configuration in a temporary
 * repository imports `@microeinhundert/workspace-checks` from.
 */
const PACKAGE_ROOT = ['..', '..'];

/**
 * The root manifest of a repository without workspaces, which every test repository holds unless it gives its own.
 */
const ROOT_MANIFEST = {
  name: 'root',
  type: 'module',
  workspaces: [],
};

/**
 * A staged git repository in a temporary folder, removed with the test's scope, holding the given files and a root
 * manifest, in which `@microeinhundert/workspace-checks` resolves to this package's build (an ignored
 * `node_modules` link), so that a `workspace-checks.config.ts` there imports it, and Effect through its `./effect`,
 * as a configuration in a repository does.
 */
export const binRepository = Effect.fnUntraced(function* (files: FileTree, extras: RepositoryExtras = {}) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* temporaryRepository(
    Struct.assign(
      {
        '.gitignore': 'node_modules/\n',
        'package.json': ROOT_MANIFEST,
      },
      files,
    ),
    extras,
  );

  yield* fileSystem.makeDirectory(path.join(root, 'node_modules', '@microeinhundert'), {
    recursive: true,
  });
  yield* fileSystem.symlink(path.join(import.meta.dirname, ...PACKAGE_ROOT), path.join(root, 'node_modules', '@microeinhundert', 'workspace-checks'));

  return root;
});

/**
 * What a run of the bin answered.
 */
export interface BinRun {
  readonly exitCode: number;
  readonly stderr: string;
  readonly stdout: string;
}

/**
 * This package's folder, whose built `dist/` the bin's suites run and read. It stops the test with what the global
 * setup found wrong with the bundle (`tests/helpers/bundle-freshness.ts`), a bundle that is not built or built from
 * other sources than the current ones, so a run that skipped the build never tests old code.
 */
export const packageRoot = Effect.gen(function* () {
  const path = yield* Path.Path;
  const problem = inject('staleBundle');

  if (String.isNonEmpty(problem)) {
    return yield* Effect.die(new Error(problem));
  }

  return path.join(import.meta.dirname, ...PACKAGE_ROOT);
});

/**
 * How Node starts the bin beside the test's own environment: the variables it gets (one given as `undefined` is left
 * out) and the Node options that come before the bin.
 */
export interface BinLaunch {
  readonly env: { readonly [Name in string]: string | undefined };
  readonly nodeOptions: readonly string[];
}

/**
 * The launch of every run that names none: the test's own environment and no Node options.
 */
const PLAIN_LAUNCH: BinLaunch = {
  env: {},
  nodeOptions: [],
};

/**
 * A bin file and how Node starts it.
 */
export interface LaunchedBin extends BinLaunch {
  readonly file: string;
}

/**
 * The given bin file, started with the test's own environment and no Node options.
 */
export const plainBin = (file: string): LaunchedBin => {
  return {
    ...PLAIN_LAUNCH,
    file,
  };
};

/**
 * Runs the given bin file with Node as its launch says, with the given arguments, in the given folder.
 */
export const runBinFile = Effect.fnUntraced(function* (bin: LaunchedBin, cwd: string, args: readonly string[]) {
  const run = yield* runProcess(
    ChildProcess.make('node', [...bin.nodeOptions, bin.file, ...args], {
      cwd,
      // Coverage of the test run would make the bin write its own report; the bin's code is the bundle's, not src/.
      env: Struct.assign(Record.fromEntries([['NODE_V8_COVERAGE', undefined]]), bin.env),
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );

  const answered: BinRun = {
    exitCode: run.exitCode,
    stderr: run.stderr,
    stdout: run.stdout,
  };

  return answered;
});

/**
 * Runs the bin as the package manager links it (`bin/workspace-checks.mjs`, which loads the bundle in `dist/`) with
 * the given arguments, in the given folder, launched as the given launch says, its compile cache in the test run's own
 * folder; `dist/` is built before the suites run (`turbo.json`, `npm run build`).
 */
export const runBin = Effect.fnUntraced(function* (cwd: string, args: readonly string[], launch: BinLaunch = PLAIN_LAUNCH) {
  const path = yield* Path.Path;
  const root = yield* packageRoot;

  return yield* runBinFile(
    {
      ...launch,
      // The run's own compile-cache folder (`tests/helpers/compile-cache-isolation.ts`), not the package's
      // `node_modules/.cache`, kept on although `test:coverage` turns the compile cache off for its own process; a
      // launch may name another.
      env: Struct.assign(
        {
          NODE_COMPILE_CACHE: inject('compileCache'),
          NODE_DISABLE_COMPILE_CACHE: undefined,
        },
        launch.env,
      ),
      file: path.join(root, 'bin', 'workspace-checks.mjs'),
    },
    cwd,
    args,
  );
});
