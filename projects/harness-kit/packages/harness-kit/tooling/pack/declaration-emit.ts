import { type ProcessRun, runProcess } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, FileSystem, Option, Path, pipe, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { DeclarationEmitFailed } from './declaration-emit-failures.ts';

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
 * Runs the build's declaration emit (`tsc --declaration --emitDeclarationOnly --noCheck`) of the given tsconfig into the
 * given output folder, rooted at the package, listing every file it writes.
 */
const emitDeclarations = (packageRoot: string, tsconfig: string, outDir: string) => {
  return runProcess(
    ChildProcess.make('tsc', ['--noEmit', 'false', '--declaration', '--emitDeclarationOnly', '-p', tsconfig, '--outDir', outDir, '--rootDir', packageRoot, '--noCheck', '--listEmittedFiles'], {
      cwd: packageRoot,
      forceKillAfter: TSC_SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );
};

/**
 * The files a declaration emit wrote, as `--listEmittedFiles` names them; it fails when `tsc` did not emit (an exit code
 * other than 0 or 2) or emitted nothing, since a run that emitted nothing cannot show the build writes nothing outside.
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
 * The declarations the build's declaration emit writes outside its output folder, from the given tsconfig of a package.
 * `vp pack` emits declarations with `tsc --declaration --emitDeclarationOnly --noCheck`, its `--outDir` a temporary
 * folder and its `--rootDir` the package (rolldown-plugin-dts' tsgo generator); a file of the program outside the package
 * fails with TS6059 and is still written, beside its source, so a tsconfig whose program reaches past `src/` (the
 * package's own `tsconfig.json`, which includes the repository's `harness.config.ts`) writes `harness.config.d.ts` into
 * the repository. This runs the same emit into a temporary folder and lists what it wrote elsewhere, as absolute paths.
 */
export const declarationsOutside = Effect.fn('declarationsOutside')(function* (packageRoot: string, tsconfig: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const scratch = yield* fileSystem.makeTempDirectoryScoped({
    prefix: 'declaration-emit-',
  });

  const outDir = path.join(scratch, ...OUTPUT_DEPTH);

  const run = yield* emitDeclarations(packageRoot, tsconfig, outDir);
  const emitted = yield* writtenDeclarations(run);

  return Array.filter(emitted, (file) => {
    return pipe(path.relative(outDir, file), String.startsWith('..'));
  });
}, Effect.scoped);
