import { Array, Effect, FileSystem, Function, Path, pipe } from 'effect';

import type { GeneratedPage } from '#src/shared/model/markdown.ts';

/**
 * The files of a folder below a content folder, however deep, as paths below the content folder; not its subfolders.
 */
const filesBelow = Effect.fnUntraced(function* (contentFolder: string, folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const entries = yield* fileSystem.readDirectory(path.join(contentFolder, folder), {
    recursive: true,
  });

  const files = yield* Effect.filter(
    entries,
    (entry) => {
      return Effect.map(fileSystem.stat(path.join(contentFolder, folder, entry)), (info) => {
        return info.type === 'File';
      });
    },
    {
      concurrency: 8,
    },
  );

  return Array.map(files, (file) => {
    return path.join(folder, file);
  });
});

/**
 * The files below a content folder that a generated folder or file holds: the files of a folder, the file itself, and
 * none where it is not there.
 */
const filesOf = Effect.fnUntraced(function* (contentFolder: string, generated: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const target = path.join(contentFolder, generated);
  const there = yield* fileSystem.exists(target);

  if (!there) {
    return [];
  }

  const info = yield* fileSystem.stat(target);

  if (info.type !== 'File') {
    return yield* filesBelow(contentFolder, generated);
  }

  return [generated];
});

/**
 * Writes one generated page below the given content folder, making the folder it goes in, unless the file already holds
 * the page's text: a page left alone keeps its modification time, so a change of the file times means a change of the
 * page.
 */
const writePageIfChanged = Effect.fn('writePageIfChanged')(function* (contentFolder: string, page: GeneratedPage) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(contentFolder, page.file);

  const current = yield* fileSystem.readFileString(file).pipe(Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.undefined)));

  if (current === page.text) {
    return;
  }

  yield* fileSystem.makeDirectory(path.dirname(file), {
    recursive: true,
  });
  yield* fileSystem.writeFileString(file, page.text);
});

/**
 * Removes the files of the generated folders (and the generated files) below a content folder that none of the given
 * pages is, so a page whose source went away goes with it.
 */
const removeUngenerated = Effect.fn('removeUngenerated')(function* (contentFolder: string, generated: readonly string[], pages: readonly GeneratedPage[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const wanted = Array.map(pages, (page) => {
    return page.file;
  });

  const existing = yield* Effect.forEach(
    generated,
    (entry) => {
      return filesOf(contentFolder, entry);
    },
    {
      concurrency: 1,
    },
  );

  const ungenerated = pipe(existing, Array.flatten, Array.difference(wanted));

  yield* Effect.forEach(
    ungenerated,
    (file) => {
      return fileSystem.remove(path.join(contentFolder, file), {
        force: true,
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Writes the generated pages into the given content folder and returns their files: a page only where its text changed,
 * and removing the files of the generated folders (and the generated files) that no page is generated for any more, so
 * a page whose source went away goes with it; it writes and removes nowhere else.
 */
export const writeChangedPages = Effect.fn('writeChangedPages')(function* (contentFolder: string, generated: readonly string[], pages: readonly GeneratedPage[]) {
  yield* removeUngenerated(contentFolder, generated, pages);

  yield* Effect.forEach(
    pages,
    (page) => {
      return writePageIfChanged(contentFolder, page);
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
