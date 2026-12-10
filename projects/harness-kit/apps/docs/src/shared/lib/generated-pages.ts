import { writeChangedPages } from '@microeinhundert/docs/shared/lib/generated-pages.ts';
import { workspaceRoot } from '@microeinhundert/workspaces';
import { Effect, FileSystem, Path } from 'effect';
import { Url } from 'effect/http';

import { GLOSSARY_FILE, glossaryPage } from '#src/shared/model/glossary.ts';
import { decodeHarnessKitReference } from '#src/shared/model/harness-kit-reference.ts';
import { HarnessKitReferenceMissing } from '#src/shared/model/reference-failures.ts';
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
 * The reference harness-kit's build wrote into the given folder of its bundle, read and decoded; a folder without one
 * fails with what builds it.
 */
export const readHarnessKitReference = Effect.fn('readHarnessKitReference')(function* (dist: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(dist, 'reference.json');

  const text = yield* fileSystem.readFileString(file).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.fail(
        HarnessKitReferenceMissing.make({
          message: `${file} is missing: harness-kit's build writes it, so build the kit first (npm run build --prefix projects/harness-kit/packages/harness-kit; the root prepare script builds it on npm ci).`,
        }),
      );
    }),
  );

  return yield* decodeHarnessKitReference(text);
});

/**
 * The reference harness-kit's build wrote beside its bundle, read and decoded.
 */
export const harnessKitReference = Effect.gen(function* () {
  const dist = yield* harnessKitDist;

  return yield* readHarnessKitReference(dist);
});

/**
 * harness-kit's glossary, relative to the repository's root, whose "Language" section the Glossary page shows.
 */
const GLOSSARY_SOURCE = 'projects/harness-kit/GLOSSARY.md';

/**
 * harness-kit's glossary, whose terms the Glossary page shows.
 */
export const repositoryGlossary = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* workspaceRoot(import.meta.dirname);

  return yield* fileSystem.readFileString(path.join(root, GLOSSARY_SOURCE));
});

/**
 * The pages the build generates: the reference pages, from harness-kit's reference, and the Glossary page from
 * harness-kit's `GLOSSARY.md`. No hand-written page embeds a generated one: the guides link to the reference.
 */
export const generatedPages = Effect.gen(function* () {
  const reference = yield* harnessKitReference;
  const references = yield* referencePages(reference);
  const glossary = yield* repositoryGlossary;
  const glossaryText = yield* glossaryPage(glossary);

  return [...references, glossaryText];
});

/**
 * The folders and files, relative to `content/docs/`, only the build writes: a page is written only when its text
 * changed, and a file no page is generated for any more is removed, with the folders it leaves empty.
 */
export const GENERATED_FOLDERS = [REFERENCE_FOLDER, GLOSSARY_FILE];

/**
 * Writes the generated pages into the given content folder, each only where its text changed, and removes the files of
 * the generated folders that no page is generated for any more, so a page whose source went away goes with it; it
 * writes nowhere else.
 */
export const writeGeneratedPages = Effect.fn('writeGeneratedPages')(function* (contentFolder: string) {
  const pages = yield* generatedPages;

  return yield* writeChangedPages(contentFolder, GENERATED_FOLDERS, pages);
});
