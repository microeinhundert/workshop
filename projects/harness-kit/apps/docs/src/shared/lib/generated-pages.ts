import { writeChangedPages } from '@microeinhundert/docs/generators';
import { Effect } from 'effect';

import { harnessKitReference, repositoryGlossary } from '#src/shared/lib/harness-kit-sources.ts';
import { GLOSSARY_FILE, glossaryPage } from '#src/shared/model/glossary.ts';
import { REFERENCE_FOLDER, referencePages } from '#src/shared/model/reference/reference-pages.ts';

/**
 * The pages the build generates: the reference pages, from harness-kit's reference, and the Glossary page from
 * harness-kit's `GLOSSARY.md`. No hand-written page embeds a generated one: the guides link to the reference.
 */
const generatedPages = Effect.gen(function* () {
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
