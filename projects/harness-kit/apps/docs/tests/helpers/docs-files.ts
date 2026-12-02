import { Array, Effect, FileSystem, Function, Path, pipe, Predicate, String } from 'effect';

import { GENERATED_FOLDERS, harnessKitDocs } from '#src/shared/lib/generated-pages.ts';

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
export const CONTENT_FOLDER = 'content/docs';

/**
 * Whether a path below the content folder is a file only the build writes, or lies in a folder only the build writes.
 */
const isGenerated = (file: string) => {
  return Array.some(GENERATED_FOLDERS, (generated) => {
    return file === generated || pipe(file, String.startsWith(`${generated}/`));
  });
};

/**
 * The MDX pages of the content folder whose path below it the given predicate keeps.
 */
const contentPages = Effect.fn('contentPages')(function* (keep: Predicate.Predicate<string>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const files = yield* fileSystem.readDirectory(CONTENT_FOLDER, {
    recursive: true,
  });

  const pages = Array.filter(files, (file) => {
    return pipe(file, String.endsWith('.mdx')) && keep(file);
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
 * The MDX pages of the content folder written by hand: every one but those of the folders the build generates.
 */
export const handWrittenPages = contentPages(Predicate.not(isGenerated));

/**
 * Every MDX page of the content folder, the ones the build generates (reference and internals) included.
 */
export const everyContentPage = contentPages(Function.constTrue);

/**
 * Every page of the docs written by hand: the site's own and the kit's README and `docs/` files the site renders.
 */
export const docsPages = Effect.gen(function* () {
  const site = yield* handWrittenPages;
  const { docs, readme } = yield* harnessKitDocs;

  const kit = Array.map(docs, (doc): WrittenPage => {
    return {
      file: `projects/harness-kit/packages/harness-kit/docs/${doc.name}`,
      text: doc.text,
    };
  });

  return [
    ...site,
    {
      file: 'projects/harness-kit/packages/harness-kit/README.md',
      text: readme,
    },
    ...kit,
  ];
});
