import { type ProcessRun, runProcess } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, FileSystem, Option, Path, pipe, Result, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { DeclarationEmitFailed } from './declaration-emit-failures.ts';
import { bundledSources } from './source-hashes.ts';

/**
 * How long `tsc` gets to stop before it is killed.
 */
const TSC_SHUTDOWN_GRACE = Duration.seconds(2);

/**
 * How `tsc --listEmittedFiles` names a file it wrote.
 */
const EMITTED_FILE = /^TSFILE: (?<file>.+)$/u;

/**
 * The exit codes of a `tsc` run that emitted: 0 without errors, 2 with errors it emitted through (`--noCheck` leaves
 * only the program's own, such as TS6059 for a file outside the root).
 */
const EMITTING_EXIT_CODES = [0, 2];

/**
 * The failure of a declaration emit that cannot tell what the build writes, with what `tsc` printed.
 */
const emitFailed = (run: ProcessRun, reason: string) => {
  return DeclarationEmitFailed.make({
    exitCode: run.exitCode,
    message: `The declaration emit cannot tell what the build writes: ${reason}; its output is below.\n${run.stdout}${run.stderr}`,
    stderr: run.stderr,
    stdout: run.stdout,
  });
};

/**
 * How many folders the output folder sits below the temporary folder of a check, so that a declaration that climbs out
 * of it by the depth of the package in the repository still lands inside the temporary folder.
 */
const OUTPUT_DEPTH = ['a', 'b', 'c', 'out'];

/**
 * The files `tsc --listEmittedFiles` says it wrote, from its standard output.
 */
const emittedFiles = (stdout: string): readonly string[] => {
  return Array.flatMap(String.split(stdout, '\n'), (line) => {
    return pipe(
      line,
      String.match(EMITTED_FILE),
      Option.flatMapNullishOr((match) => {
        return match.groups?.file;
      }),
      Option.toArray,
    );
  });
};

/**
 * Where the emit is rooted, the root of the file system as the build's generator roots it, and which folders its
 * program may reach: the package and the `src/` of each workspace package its build bundles, whose declarations the
 * build carries.
 */
interface EmitScope {
  readonly folders: readonly string[];
  readonly root: string;
}

/**
 * The scope of the emit of the package at the given root: rooted at the root of the file system, as
 * rolldown-plugin-dts' tsgo generator roots the build's (`path.parse(path.resolve(tsconfig)).root`), and reaching the
 * package and the sources of the workspace packages its build bundles (`bundledSources`), which its declaration program
 * reaches through `paths`, as the bundle carries their types; the package alone where it lies in no workspace.
 */
const emitScope = Effect.fn('emitScope')(function* (packageRoot: string) {
  const path = yield* Path.Path;

  const sources = yield* bundledSources(packageRoot).pipe(
    Effect.catchTag('ManifestFolderMissing', () => {
      return Effect.succeed(Array.empty<string>());
    }),
  );

  const folders = Array.prepend(
    Array.map(sources, (source) => {
      return path.resolve(packageRoot, source);
    }),
    packageRoot,
  );

  const scope: EmitScope = {
    folders,
    root: path.parse(packageRoot).root,
  };

  return scope;
});

/**
 * Runs the build's declaration emit (`tsc --declaration --emitDeclarationOnly --noCheck`) of the given tsconfig into
 * the given output folder, rooted at the root of the given scope, listing every file it writes.
 */
const emitDeclarations = (packageRoot: string, scope: EmitScope, emit: { readonly outDir: string; readonly tsconfig: string }) => {
  const { outDir, tsconfig } = emit;
  const rootDir = scope.root;

  return runProcess(
    ChildProcess.make('tsc', ['--noEmit', 'false', '--declaration', '--emitDeclarationOnly', '-p', tsconfig, '--outDir', outDir, '--rootDir', rootDir, '--noCheck', '--listEmittedFiles'], {
      cwd: packageRoot,
      forceKillAfter: TSC_SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );
};

/**
 * The files a declaration emit wrote, as `--listEmittedFiles` names them; it fails when `tsc` did not emit (an exit
 * code other than 0 or 2) or emitted nothing, since a run that emitted nothing cannot show the build writes nothing
 * outside.
 */
const writtenDeclarations = Effect.fnUntraced(function* (run: ProcessRun) {
  const emitted = emittedFiles(run.stdout);

  if (!Array.contains(EMITTING_EXIT_CODES, run.exitCode)) {
    return yield* emitFailed(run, `tsc exited with ${run.exitCode}`);
  }

  if (!Array.isReadonlyArrayNonEmpty(emitted)) {
    return yield* emitFailed(run, 'tsc wrote no declaration');
  }

  return emitted;
});

/**
 * The declarations of files the build's declaration emit should not reach, from the given tsconfig of a package, each
 * named beside its source as an absolute path. `vp pack` emits declarations with `tsc --declaration
 * --emitDeclarationOnly --noCheck`, its `--outDir` a temporary folder and its `--rootDir` the root of the file system
 * (rolldown-plugin-dts' tsgo generator), so every file of the program gets a declaration, and a tsconfig whose program
 * reaches past `src/` (the package's own `tsconfig.json`, which includes the repository's `harness.config.ts`) declares
 * the repository's files too. An emit rooted at the package, as the generator once rooted it, writes the declaration of
 * a file outside the package beside that file, failing with TS6059.
 *
 * This runs the same emit into a temporary folder (`emitScope`) and lists each declaration of a file outside the
 * package and the sources of the workspace packages the build bundles, which are part of the program by design (the
 * bundle carries their types), and anything written outside the output folder as it is.
 */
export const declarationsOutside = Effect.fn('declarationsOutside')(function* (packageRoot: string, tsconfig: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const scratch = yield* fileSystem.makeTempDirectoryScoped({
    prefix: 'declaration-emit-',
  });

  const outDir = path.join(scratch, ...OUTPUT_DEPTH);

  const scope = yield* emitScope(packageRoot);

  const run = yield* emitDeclarations(packageRoot, scope, {
    outDir,
    tsconfig,
  });

  const emitted = yield* writtenDeclarations(run);

  /**
   * Whether a declaration's place beside its source lies in the package or a source the build bundles.
   */
  const isInScope = (beside: string) => {
    return Array.some(scope.folders, (folder) => {
      return !pipe(path.relative(folder, beside), String.startsWith('..'));
    });
  };

  return Array.filterMap(emitted, (file) => {
    const relative = path.relative(outDir, file);

    if (pipe(relative, String.startsWith('..'))) {
      return Result.succeed(file);
    }

    const beside = path.join(scope.root, relative);

    if (isInScope(beside)) {
      return Result.failVoid;
    }

    return Result.succeed(beside);
  });
}, Effect.scoped);
