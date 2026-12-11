import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, Path, Record, Struct } from 'effect';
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
 * This package's folder.
 */
export const packageRoot = Effect.gen(function* () {
  const path = yield* Path.Path;

  return path.join(import.meta.dirname, ...PACKAGE_ROOT);
});

/**
 * Runs the given bin file with Node, with the given arguments, in the given folder.
 */
export const runBinFile = Effect.fnUntraced(function* (bin: string, cwd: string, args: readonly string[]) {
  const run = yield* runProcess(
    ChildProcess.make('node', [bin, ...args], {
      cwd,
      // Coverage of the test run would make the bin write its own report; the bin's code is the bundle's, not src/.
      env: Record.fromEntries([['NODE_V8_COVERAGE', undefined]]),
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
 * the given arguments, in the given folder; `dist/` is built before the suites run (`turbo.json`, `npm run build`).
 */
export const runBin = Effect.fnUntraced(function* (cwd: string, args: readonly string[]) {
  const path = yield* Path.Path;
  const root = yield* packageRoot;

  return yield* runBinFile(path.join(root, 'bin', 'workspace-checks.mjs'), cwd, args);
});
