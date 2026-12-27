import { CONTENT_FOLDER, contentPages, type WrittenPage } from '@microeinhundert/docs/testing';
import { Array, Effect, FileSystem, Function, Path, pipe, Predicate, String } from 'effect';

import { GENERATED_FOLDERS } from '#src/shared/lib/generated-pages.ts';
import { harnessKitDist } from '#src/shared/lib/harness-kit-sources.ts';

/**
 * The folder of the Guides tab, below this package: every hand-written page, which the quoted page paths of the
 * checks are relative to.
 */
export const GUIDES_FOLDER = `${CONTENT_FOLDER}/(guides)`;

/**
 * Whether a path below the content folder is a file only the build writes, or lies in a folder only the build writes.
 */
const isGenerated = (file: string) => {
  return Array.some(GENERATED_FOLDERS, (generated) => {
    return file === generated || pipe(file, String.startsWith(`${generated}/`));
  });
};

/**
 * The MDX pages of the content folder written by hand: every one but those of the folders the build generates.
 */
export const handWrittenPages = contentPages(Predicate.not(isGenerated));

/**
 * Every MDX page of the content folder, the ones the build generates (the reference) included.
 */
export const everyContentPage = contentPages(Function.constTrue);

/**
 * The README of harness-kit and the files of its `docs/` folder, read from the installed package: written by hand like
 * the site's pages, and held to the same names.
 */
const harnessKitDocs = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const dist = yield* harnessKitDist;
  const folder = path.join(dist, '..', 'docs');
  const readme = yield* fileSystem.readFileString(path.join(dist, '..', 'README.md'));
  const names = yield* fileSystem.readDirectory(folder);

  const docs = yield* Effect.forEach(
    Array.filter(names, String.endsWith('.md')),
    Effect.fnUntraced(function* (name: string) {
      const text = yield* fileSystem.readFileString(path.join(folder, name));

      const doc: WrittenPage = {
        file: name,
        text,
      };

      return doc;
    }),
    {
      concurrency: 1,
    },
  );

  return {
    docs,
    readme,
  };
});

/**
 * Every page of the docs written by hand: the site's own and the kit's README and `docs/` files.
 */
export const docsPages = Effect.gen(function* () {
  const site = yield* handWrittenPages;
  const { docs, readme } = yield* harnessKitDocs;

  const kit = Array.map(docs, (doc): WrittenPage => {
    return {
      file: `projects/harness-kit/packages/harness-kit/docs/${doc.file}`,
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
