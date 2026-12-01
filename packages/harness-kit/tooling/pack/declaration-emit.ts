import { runProcess } from '@studio/effect-kit';
import { Array, Duration, Effect, FileSystem, Option, Path, pipe, String } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * How long `tsc` gets to stop before it is killed.
 */
const TSC_SHUTDOWN_GRACE = Duration.seconds(2);

/**
 * How `tsc --listEmittedFiles` names a file it wrote.
 */
const EMITTED_FILE = /^TSFILE: (?<file>.+)$/u;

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

  const run = yield* runProcess(
    ChildProcess.make('tsc', ['--noEmit', 'false', '--declaration', '--emitDeclarationOnly', '-p', tsconfig, '--outDir', outDir, '--rootDir', packageRoot, '--noCheck', '--listEmittedFiles'], {
      cwd: packageRoot,
      forceKillAfter: TSC_SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );

  return Array.filter(emittedFiles(run.stdout), (file) => {
    return pipe(path.relative(outDir, file), String.startsWith('..'));
  });
}, Effect.scoped);
