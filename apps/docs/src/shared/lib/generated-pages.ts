import { Array, Effect, FileSystem, Path, String } from 'effect';
import { Url } from 'effect/http';

import { decodeHarnessKitReference } from '#src/shared/model/harness-kit-reference.ts';
import { KIT_DOCS_FOLDER, type KitDoc, kitDocsPages } from '#src/shared/model/kit-docs-pages.ts';
import type { GeneratedPage } from '#src/shared/model/markdown.ts';
import { REFERENCE_FOLDER, referencePages } from '#src/shared/model/reference/reference-pages.ts';

/**
 * The folder of harness-kit's bundled entries, beside which its build writes `reference.json`: the folder of the
 * module `@microeinhundert/harness-kit` resolves to.
 */
export const harnessKitDist = Effect.gen(function* () {
  const path = yield* Path.Path;
  const url = yield* Effect.fromResult(Url.fromString(import.meta.resolve('@microeinhundert/harness-kit')));
  const entry = yield* path.fromFileUrl(url);

  return path.dirname(entry);
});

/**
 * The reference harness-kit's build wrote, read and decoded.
 */
export const harnessKitReference = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const dist = yield* harnessKitDist;
  const text = yield* fileSystem.readFileString(path.join(dist, 'reference.json'));

  return yield* decodeHarnessKitReference(text);
});

/**
 * A file of harness-kit's `docs/` folder.
 */
const readKitDoc = Effect.fn('readKitDoc')(function* (folder: string, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(folder, name));

  const doc: KitDoc = {
    name,
    text,
  };

  return doc;
});

/**
 * The README of harness-kit and the files of its `docs/` folder, read from the installed package.
 */
export const harnessKitDocs = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const dist = yield* harnessKitDist;
  const folder = path.join(dist, '..', 'docs');
  const readme = yield* fileSystem.readFileString(path.join(dist, '..', 'README.md'));
  const names = yield* fileSystem.readDirectory(folder);

  const docs = yield* Effect.forEach(
    Array.filter(names, String.endsWith('.md')),
    (name) => {
      return readKitDoc(folder, name);
    },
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
 * The pages the build generates: the reference pages, from harness-kit's reference, and the kit's own docs.
 */
export const generatedPages = Effect.gen(function* () {
  const reference = yield* harnessKitReference;
  const { docs, readme } = yield* harnessKitDocs;
  const references = yield* referencePages(reference);
  const kitPages = yield* kitDocsPages(readme, docs);

  return [...references, ...kitPages];
});

/**
 * The folders below `content/docs/` only the build writes, each replaced as a whole.
 */
export const GENERATED_FOLDERS = [REFERENCE_FOLDER, KIT_DOCS_FOLDER];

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
 * Writes the generated pages into the given content folder, replacing the folders they go in, so a page whose source
 * went away goes with it.
 */
export const writeGeneratedPages = Effect.fn('writeGeneratedPages')(function* (contentFolder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const pages = yield* generatedPages;

  yield* Effect.forEach(
    GENERATED_FOLDERS,
    (folder) => {
      return fileSystem.remove(path.join(contentFolder, folder), REMOVE_ALL);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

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
