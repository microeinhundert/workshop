import type { GeneratedPage } from '@microeinhundert/docs/shared/model/markdown.ts';
import { workspaceRoot } from '@microeinhundert/oxlint-config/workspace-root';
import { Array, Effect, FileSystem, Path, String } from 'effect';
import { Url } from 'effect/http';

import { GLOSSARY_FILE, glossaryPage } from '#src/shared/model/glossary.ts';
import { decodeHarnessKitReference } from '#src/shared/model/harness-kit-reference.ts';
import { KIT_DOCS_FOLDER, type KitDoc, kitDocsPages } from '#src/shared/model/kit-docs-pages.ts';
import { HarnessKitReferenceMissing } from '#src/shared/model/reference-failures.ts';
import { OPTION_TABLES_FOLDER, optionTablePages } from '#src/shared/model/reference/option-tables.ts';
import { GLANCE_FOLDER, glancePages } from '#src/shared/model/reference/policy-glance.ts';
import { REFERENCE_FOLDER, referencePages } from '#src/shared/model/reference/reference-pages.ts';
import { DIAGRAMS_FOLDER, REPOSITORY_CONFIG } from '#src/shared/model/repository-link.ts';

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
 * harness-kit's glossary, relative to the repository's root, whose "Language" section the Glossary page shows.
 */
export const GLOSSARY_SOURCE = 'projects/harness-kit/GLOSSARY.md';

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
 * The pages the build generates: the reference pages, from harness-kit's reference, the option tables and "At a
 * glance" cards of the built-in Policies, which the Policy pages embed, the kit's own docs, and the Glossary page from
 * harness-kit's `GLOSSARY.md`.
 */
export const generatedPages = Effect.gen(function* () {
  const reference = yield* harnessKitReference;
  const { docs, readme } = yield* harnessKitDocs;
  const references = yield* referencePages(reference);
  const optionTables = yield* optionTablePages(reference);
  const glances = yield* glancePages(reference);
  const kitPages = yield* kitDocsPages(readme, docs);
  const glossary = yield* repositoryGlossary;
  const glossaryText = yield* glossaryPage(glossary);

  return [...references, ...optionTables, ...glances, ...kitPages, glossaryText];
});

/**
 * The folders and files, relative to `content/docs/`, only the build writes, each replaced as a whole.
 */
export const GENERATED_FOLDERS = [REFERENCE_FOLDER, OPTION_TABLES_FOLDER, GLANCE_FOLDER, KIT_DOCS_FOLDER, GLOSSARY_FILE];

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
 * Copies the repository's own files the pages embed into the given folder (`content/repository/`, beside the content
 * folder): the repository's `harness.config.ts`, found by lookup from this module, and the kit's
 * diagrams. The copies replace what an earlier run left, so the pages reach those files by a path inside the package
 * and nothing in it points above itself.
 */
const copyRepositoryFiles = Effect.fn('copyRepositoryFiles')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* workspaceRoot(import.meta.dirname);
  const dist = yield* harnessKitDist;

  yield* fileSystem.remove(folder, REMOVE_ALL);
  yield* fileSystem.makeDirectory(folder, {
    recursive: true,
  });
  yield* fileSystem.copyFile(path.join(root, REPOSITORY_CONFIG), path.join(folder, REPOSITORY_CONFIG));
  yield* fileSystem.copy(path.join(dist, '..', 'docs', 'diagrams'), path.join(folder, DIAGRAMS_FOLDER));
});

/**
 * Writes the generated pages into the given content folder, replacing the folders they go in, so a page whose source
 * went away goes with it, and the repository's files the pages embed into the given repository folder, which it
 * replaces whole; it writes nowhere else.
 */
export const writeGeneratedPages = Effect.fn('writeGeneratedPages')(function* (contentFolder: string, repositoryFolder: string) {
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

  yield* copyRepositoryFiles(repositoryFolder);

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
