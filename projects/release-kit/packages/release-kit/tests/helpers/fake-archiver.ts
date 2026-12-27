import { Array, Effect, FileSystem, Path, Record, Schema } from 'effect';

import type { Archiver } from '#src/shared/api/archiver.ts';
import { siteFiles } from '#tests/helpers/fake-site.ts';

/**
 * An archive as the fake `tar` writes it: each file's text by its path from the archive's top.
 */
const ArchivedFilesSchema = Schema.fromJsonString(Schema.Record(Schema.String, Schema.String));

/**
 * The files of an entry by their path from the archive's top: a file's own, or each file of a folder.
 */
const entryFiles = Effect.fnUntraced(function* (folder: string, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const source = path.join(folder, name);
  const { type } = yield* fileSystem.stat(source).pipe(Effect.orDie);

  if (type !== 'File') {
    const files = yield* siteFiles(source);

    return Record.mapKeys(files, (file) => {
      return path.join(name, file);
    });
  }

  const text = yield* fileSystem.readFileString(source).pipe(Effect.orDie);

  return Record.singleton(name, text);
});

/**
 * The packing of release files without a `tar`: the entries' files written into the archive as JSON.
 */
export const fakeArchiver = (fileSystem: FileSystem.FileSystem, path: Path.Path): Archiver['Service'] => {
  return {
    pack: Effect.fnUntraced(function* (entries, file) {
      const packed = yield* Effect.forEach(
        entries,
        ({ folder, name }) => {
          return entryFiles(folder, name);
        },
        {
          concurrency: 1,
        },
      ).pipe(Effect.provideService(FileSystem.FileSystem, fileSystem), Effect.provideService(Path.Path, path));

      const files = Record.fromEntries(Array.flatMap(packed, Record.toEntries));
      const text = yield* Schema.encodeEffect(ArchivedFilesSchema)(files).pipe(Effect.orDie);

      yield* fileSystem.writeFileString(file, text).pipe(Effect.orDie);
    }),
  };
};
