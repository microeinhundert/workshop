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
const handWrittenPages = Effect.gen(function* () {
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
 * Every page of the docs written by hand: the site's own and release-kit's README, read from the installed package.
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
      file: 'projects/release-kit/packages/release-kit/README.md',
      text: readme,
    },
  ];
});
