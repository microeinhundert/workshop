import type { GeneratedPage } from '@microeinhundert/docs/shared/model/markdown.ts';
import { runProcess } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, FileSystem, Path } from 'effect';
import { Url } from 'effect/http';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { ReleaseKitReferenceUnreadable } from '#src/shared/model/reference-failures.ts';
import { REFERENCE_FOLDER, referencePages } from '#src/shared/model/reference/reference-pages.ts';
import { decodeReleaseKitReference } from '#src/shared/model/release-kit-reference.ts';

/**
 * The folder of `@microeinhundert/release-kit`: two folders above the module the package resolves to, its bundled
 * library in `dist/`, which its build writes.
 */
export const releaseKitFolder = Effect.gen(function* () {
  const path = yield* Path.Path;
  const url = yield* Effect.fromResult(Url.fromString(import.meta.resolve('@microeinhundert/release-kit')));
  const entry = yield* path.fromFileUrl(url);

  return path.dirname(path.dirname(entry));
});

/**
 * release-kit's tooling that prints the reference, relative to its package.
 */
const PRINT_REFERENCE = 'tooling/reference/print-reference.ts';

/**
 * What a printer of release-kit's tooling, `node` with the given arguments in the given folder, prints on standard
 * output, decoded as the reference; a run that fails quotes its standard error, where the printer writes the cause.
 */
export const printedReference = Effect.fn('printedReference')(function* (folder: string, args: readonly string[]) {
  const command = Array.join(['node', ...args], ' ');

  const run = yield* runProcess(
    ChildProcess.make('node', args, {
      cwd: folder,
      forceKillAfter: Duration.seconds(5),
      stdin: 'ignore',
    }),
  );

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* ReleaseKitReferenceUnreadable.make({
      message: `${command} in ${folder} ended with exit code ${run.exitCode}: ${run.stderr}`,
    });
  }

  return yield* decodeReleaseKitReference(run.stdout);
});

/**
 * The reference release-kit's tooling prints from its code (the command tree and the configuration's JSON Schema),
 * read and decoded; a run that fails says what it wrote.
 */
export const releaseKitReference = Effect.gen(function* () {
  const folder = yield* releaseKitFolder;

  return yield* printedReference(folder, [PRINT_REFERENCE]);
});

/**
 * The pages the build generates: the reference pages, from release-kit's reference. No hand-written page embeds a
 * generated one: the guides link to the reference.
 */
export const generatedPages = Effect.gen(function* () {
  const reference = yield* releaseKitReference;

  return yield* referencePages(reference);
});

/**
 * Removes a folder with everything in it, and nothing when it is not there.
 */
const REMOVE_ALL = {
  force: true,
  recursive: true,
};

/**
 * Writes one generated page below the given content folder, making the folder it goes in.
 */
const writePage = Effect.fn('writePage')(function* (contentFolder: string, page: GeneratedPage) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(contentFolder, page.file);

  yield* fileSystem.makeDirectory(path.dirname(file), {
    recursive: true,
  });
  yield* fileSystem.writeFileString(file, page.text);
});

/**
 * Writes the generated pages into the given content folder, replacing the reference folder they go in, so a page whose
 * source went away goes with it; it writes nowhere else.
 */
export const writeGeneratedPages = Effect.fn('writeGeneratedPages')(function* (contentFolder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const pages = yield* generatedPages;

  yield* fileSystem.remove(path.join(contentFolder, REFERENCE_FOLDER), REMOVE_ALL);

  yield* Effect.forEach(
    pages,
    (page) => {
      return writePage(contentFolder, page);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return Array.map(pages, (page) => {
    return page.file;
  });
});
