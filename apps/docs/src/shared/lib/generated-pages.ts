import { Array, Effect, FileSystem, Path } from 'effect';
import { Url } from 'effect/http';

import { decodeHarnessKitReference } from '#src/shared/model/harness-kit-reference.ts';
import type { GeneratedPage } from '#src/shared/model/markdown.ts';
import { REFERENCE_FOLDER, referencePages } from '#src/shared/model/reference/reference-pages.ts';

/**
 * The folder of harness-kit's bundled entries, beside which its build writes `reference.json`: the folder of the
 * module `@studio/harness-kit` resolves to.
 */
export const harnessKitDist = Effect.gen(function* () {
  const path = yield* Path.Path;
  const url = yield* Effect.fromResult(Url.fromString(import.meta.resolve('@studio/harness-kit')));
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
 * The pages the build generates: the reference pages, from harness-kit's reference.
 */
export const generatedPages = Effect.gen(function* () {
  const reference = yield* harnessKitReference;

  return yield* referencePages(reference);
});

/**
 * Writes the generated pages into the given content folder, replacing the folders they go in, so a page whose source
 * went away goes with it.
 */
export const writeGeneratedPages = Effect.fn('writeGeneratedPages')(function* (contentFolder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const pages = yield* generatedPages;

  yield* fileSystem.remove(path.join(contentFolder, REFERENCE_FOLDER), {
    force: true,
    recursive: true,
  });

  yield* Effect.forEach(
    pages,
    Effect.fn(function* (page: GeneratedPage) {
      const file = path.join(contentFolder, page.file);

      yield* fileSystem.makeDirectory(path.dirname(file), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(file, page.text);
    }),
    {
      concurrency: 1,
    },
  );

  return Array.map(pages, (page) => {
    return page.file;
  });
});
