import { Array, Effect, FileSystem, Path, pipe, String } from 'effect';

import { referenceGeneration } from '#src/shared/lib/generated-pages.ts';
import { REFERENCE_FOLDER } from '#src/shared/model/reference/reference-pages.ts';

/**
 * A page of the docs as it is written: where it lies, for a failure to name, and its text.
 */
export interface WrittenPage {
  readonly file: string;
  readonly text: string;
}

/**
 * The folder of the site's content, below this package.
 */
const CONTENT_FOLDER = 'content/docs';

/**
 * The MDX pages of the content folder written by hand: every one but those of the reference folder the build writes.
 */
export const handWrittenPages = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const files = yield* fileSystem.readDirectory(CONTENT_FOLDER, {
    recursive: true,
  });

  const pages = Array.filter(files, (file) => {
    return pipe(file, String.endsWith('.mdx')) && !pipe(file, String.startsWith(`${REFERENCE_FOLDER}/`));
  });

  return yield* Effect.forEach(
    pages,
    Effect.fnUntraced(function* (file: string) {
      const text = yield* fileSystem.readFileString(path.join(CONTENT_FOLDER, file));

      const page: WrittenPage = {
        file: path.join(CONTENT_FOLDER, file),
        text,
      };

      return page;
    }),
    {
      concurrency: 1,
    },
  );
});

/**
 * The text of the hand-written guide at the given path below the content folder.
 */
export const guideText = Effect.fn('guideText')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(CONTENT_FOLDER, file));
});

/**
 * Every page of the docs written by hand: the site's own and workspace-checks' README, read from the installed
 * package.
 */
export const docsPages = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const site = yield* handWrittenPages;
  const folder = yield* referenceGeneration.folder;
  const readme = yield* fileSystem.readFileString(path.join(folder, 'README.md'));

  return [
    ...site,
    {
      file: 'projects/workspace-checks/packages/workspace-checks/README.md',
      text: readme,
    },
  ];
});
