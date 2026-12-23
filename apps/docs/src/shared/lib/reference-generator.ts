import { PROCESS_GRACE, runProcess, thrownText } from '@microeinhundert/effect-kit';
import { Array, Effect, Path } from 'effect';
import { Url } from 'effect/http';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { writeChangedPages } from '#src/shared/lib/generated-pages.ts';
import type { GeneratedPage } from '#src/shared/model/markdown.ts';
import { ReferenceUnreadable } from '#src/shared/model/reference-failures.ts';

/**
 * What differs between the kits whose docs generate their reference pages from a printer in the kit's own package.
 */
export interface ReferenceGeneratorOptions<Reference, DecodeFailure, PagesFailure, PagesRequirements> {
  /**
   * Reads the reference from the text the printer writes on standard output.
   */
  readonly decode: (text: string) => Effect.Effect<Reference, DecodeFailure>;
  /**
   * The URL of the module the kit's package resolves to (`import.meta.resolve('<package>')`), which only the docs app
   * can resolve: its bundled library sits in `dist/` of the package folder.
   */
  readonly entry: () => string;
  /**
   * The pages generated from the reference.
   */
  readonly pages: (reference: Reference) => Effect.Effect<readonly GeneratedPage[], PagesFailure, PagesRequirements>;
  /**
   * The kit's tooling that prints the reference, relative to its package.
   */
  readonly printer: string;
  /**
   * The folder below `content/docs/` the pages are written into, which only the build writes.
   */
  readonly referenceFolder: string;
}

/**
 * What a printer of a kit's tooling, `node` with the given arguments in the given folder, prints on standard output,
 * decoded by the given function; a run that fails quotes its standard error, where the printer writes the cause.
 */
const printed = Effect.fn('printed')(function* <Reference, DecodeFailure>(decode: (text: string) => Effect.Effect<Reference, DecodeFailure>, folder: string, args: readonly string[]) {
  const command = Array.join(['node', ...args], ' ');

  const run = yield* runProcess(
    ChildProcess.make('node', args, {
      cwd: folder,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* ReferenceUnreadable.make({
      message: `${command} in ${folder} ended with exit code ${run.exitCode}: ${run.stderr}`,
    });
  }

  return yield* decode(run.stdout);
});

/**
 * The folder of a kit's package: two folders above the module the package resolves to, its bundled library in `dist/`,
 * which its build writes.
 */
const packageFolder = Effect.fn('packageFolder')(function* (entry: () => string) {
  const path = yield* Path.Path;

  const resolved = yield* Effect.try({
    catch: (cause) => {
      return ReferenceUnreadable.make({
        cause,
        message: `The kit's package does not resolve (${thrownText(cause)}): install the workspace with \`npm ci\` and build the kit first.`,
      });
    },
    try: entry,
  });

  const url = yield* Effect.fromResult(Url.fromString(resolved));
  const file = yield* path.fromFileUrl(url);

  return path.dirname(path.dirname(file));
});

/**
 * The generation of a kit's reference pages, which every kit's docs app does alike: it finds the kit's package folder,
 * runs the kit's printer there for the reference, generates the pages from it and writes them into the content folder.
 * A docs app passes what differs and re-exports what it needs under its own names.
 */
export const referenceGenerator = <Reference, DecodeFailure, PagesFailure, PagesRequirements>(options: ReferenceGeneratorOptions<Reference, DecodeFailure, PagesFailure, PagesRequirements>) => {
  const folder = packageFolder(options.entry);

  /**
   * What a printer of the kit's tooling, `node` with the given arguments in the given folder, prints, decoded as the
   * reference.
   */
  const printedReference = (inFolder: string, args: readonly string[]) => {
    return printed(options.decode, inFolder, args);
  };

  const reference = Effect.flatMap(folder, (inFolder) => {
    return printedReference(inFolder, [options.printer]);
  });

  const generatedPages = Effect.flatMap(reference, options.pages);

  /**
   * Writes the generated pages into the given content folder, each only where its text changed, and removes the files
   * of the reference folder that no page is generated for any more; it writes nowhere else.
   */
  const writeGeneratedPages = (contentFolder: string) => {
    return Effect.flatMap(generatedPages, (pages) => {
      return writeChangedPages(contentFolder, [options.referenceFolder], pages);
    });
  };

  return {
    folder,
    generatedPages,
    printedReference,
    reference,
    writeGeneratedPages,
  };
};
