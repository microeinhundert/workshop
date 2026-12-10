import { Array, Effect, FileSystem, Function, Order, Path, pipe } from 'effect';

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
 * Removes a folder when it is one and holds nothing: the removal refuses a folder that holds something.
 */
const removeIfEmptyFolder = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const info = yield* fileSystem.stat(folder);

  if (info.type !== 'Directory') {
    return;
  }

  yield* fileSystem.remove(folder).pipe(Effect.catchReason('PlatformError', 'DirectoryNotEmpty', Function.constant(Effect.void)));
});

/**
 * The entries below a generated folder, as paths below it, none where it is a file or not there.
 */
const entriesBelow = Effect.fnUntraced(function* (target: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const there = yield* fileSystem.exists(target);

  if (!there) {
    return [];
  }

  const info = yield* fileSystem.stat(target);

  if (info.type !== 'Directory') {
    return [];
  }

  return yield* fileSystem.readDirectory(target, {
    recursive: true,
  });
});

/**
 * Removes the folders below a generated folder that hold nothing, deepest first; not the generated folder itself.
 */
const removeEmptyFolders = Effect.fn('removeEmptyFolders')(function* (contentFolder: string, generated: string) {
  const path = yield* Path.Path;
  const target = path.join(contentFolder, generated);
  const entries = yield* entriesBelow(target);

  const deepestFirst = Array.sortWith(
    entries,
    (entry) => {
      return -entry.length;
    },
    Order.Number,
  );

  yield* Effect.forEach(
    deepestFirst,
    (entry) => {
      return removeIfEmptyFolder(path.join(target, entry));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * The files of the generated folders and generated files below a content folder that none of the given pages is.
 */
const ungeneratedFiles = Effect.fn('ungeneratedFiles')(function* (contentFolder: string, generated: readonly string[], pages: readonly GeneratedPage[]) {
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

  return pipe(existing, Array.flatten, Array.difference(wanted));
});

/**
 * Removes the files of the generated folders (and the generated files) below a content folder that none of the given
 * pages is, then the folders that leaves empty below a generated folder, so a page whose source went away goes with it.
 */
const removeUngenerated = Effect.fn('removeUngenerated')(function* (contentFolder: string, generated: readonly string[], pages: readonly GeneratedPage[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const ungenerated = yield* ungeneratedFiles(contentFolder, generated, pages);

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

  yield* Effect.forEach(
    generated,
    (entry) => {
      return removeEmptyFolders(contentFolder, entry);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Writes the generated pages into the given content folder and returns their files: a page only where its text changed,
 * and removing the files of the generated folders (and the generated files) that no page is generated for any more,
 * then the empty folders below a generated folder, so a page whose source went away goes with it; it writes and removes
 * nowhere else.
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
