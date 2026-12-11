import { writeChangedPages } from '@microeinhundert/docs/shared/lib/generated-pages.ts';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Array, Effect, Path } from 'effect';
import { Url } from 'effect/http';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { WorkspaceChecksReferenceUnreadable } from '#src/shared/model/reference-failures.ts';
import { REFERENCE_FOLDER, referencePages } from '#src/shared/model/reference/reference-pages.ts';
import { decodeWorkspaceChecksReference } from '#src/shared/model/workspace-checks-reference.ts';

/**
 * The folder of `@microeinhundert/workspace-checks`: two folders above the module the package resolves to, its bundled
 * library in `dist/`, which its build writes.
 */
export const workspaceChecksFolder = Effect.gen(function* () {
  const path = yield* Path.Path;
  const url = yield* Effect.fromResult(Url.fromString(import.meta.resolve('@microeinhundert/workspace-checks')));
  const entry = yield* path.fromFileUrl(url);

  return path.dirname(path.dirname(entry));
});

/**
 * workspace-checks' tooling that prints the reference, relative to its package.
 */
const PRINT_REFERENCE = 'tooling/reference/print-reference.ts';

/**
 * What a printer of workspace-checks' tooling, `node` with the given arguments in the given folder, prints on standard
 * output, decoded as the reference; a run that fails quotes its standard error, where the printer writes the cause.
 */
export const printedReference = Effect.fn('printedReference')(function* (folder: string, args: readonly string[]) {
  const command = Array.join(['node', ...args], ' ');

  const run = yield* runProcess(
    ChildProcess.make('node', args, {
      cwd: folder,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* WorkspaceChecksReferenceUnreadable.make({
      message: `${command} in ${folder} ended with exit code ${run.exitCode}: ${run.stderr}`,
    });
  }

  return yield* decodeWorkspaceChecksReference(run.stdout);
});

/**
 * The reference workspace-checks' tooling prints from its code (the command tree, the configuration's JSON Schema and
 * the built-in constructors), read and decoded; a run that fails says what it wrote.
 */
export const workspaceChecksReference = Effect.gen(function* () {
  const folder = yield* workspaceChecksFolder;

  return yield* printedReference(folder, [PRINT_REFERENCE]);
});

/**
 * The pages the build generates: the reference pages, from workspace-checks' reference. No hand-written page embeds a
 * generated one: the guides link to the reference.
 */
export const generatedPages = Effect.gen(function* () {
  const reference = yield* workspaceChecksReference;

  return yield* referencePages(reference);
});

/**
 * Writes the generated pages into the given content folder, each only where its text changed, and removes the files of
 * the reference folder that no page is generated for any more, so a page whose source went away goes with it; it
 * writes nowhere else.
 */
export const writeGeneratedPages = Effect.fn('writeGeneratedPages')(function* (contentFolder: string) {
  const pages = yield* generatedPages;

  return yield* writeChangedPages(contentFolder, [REFERENCE_FOLDER], pages);
});
