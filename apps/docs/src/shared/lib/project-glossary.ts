import { Array, Effect, FileSystem, Function, Path } from 'effect';

import { writeChangedPages } from '#src/shared/lib/generated-pages.ts';
import { GLOSSARY_FILE, glossaryPage, requirePublishedTerms } from '#src/shared/model/glossary.ts';
import { PROJECT_GLOSSARY } from '#src/shared/model/site-sources.ts';

/**
 * The folder of a project, from the content folder of its docs app (`projects/<project>/apps/docs/content/docs`).
 */
const PROJECT_FROM_CONTENT = '../../../..';

/**
 * The terms the docs with the given content folder publish, from the `GLOSSARY.md` of their
 * project; none for a project without one. Fails where the glossary cannot be read.
 */
export const projectTerms = Effect.fn('projectTerms')(function* (contentFolder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const glossary = yield* fileSystem.readFileString(path.resolve(contentFolder, PROJECT_FROM_CONTENT, PROJECT_GLOSSARY)).pipe(Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeed(''))));

  return yield* Effect.fromResult(requirePublishedTerms(glossary));
});

/**
 * Writes the Glossary page into the given content folder, from the glossary of the
 * project it lies in, and removes it where the project has no term to publish.
 */
export const writeGlossaryPage = Effect.fn('writeGlossaryPage')(function* (contentFolder: string) {
  const terms = yield* projectTerms(contentFolder);

  if (Array.isReadonlyArrayEmpty(terms)) {
    return yield* writeChangedPages(contentFolder, [GLOSSARY_FILE], []);
  }

  const page = yield* glossaryPage(terms);

  return yield* writeChangedPages(contentFolder, [GLOSSARY_FILE], [page]);
});
