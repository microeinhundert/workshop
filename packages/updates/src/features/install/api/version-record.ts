import { absentWhenUnreadable } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, Option, Path, type PlatformError, Schema } from 'effect';

import { LibraryUnusable } from '#src/features/install/model/install-failures.ts';
import type { Product } from '#src/features/version-list/model/product.ts';
import type { Version } from '#src/features/version-list/model/version.ts';

/**
 * The record of an installed Version: a file in its folder, written
 * once the Version is whole, that says of it what the Version list did.
 */
export interface VersionRecord<Listed extends Version> {
  /**
   * The Version a folder says it holds, none where its record is
   * missing or of another shape, as one a later app wrote may be.
   */
  readonly read: (folder: string) => Effect.Effect<Option.Option<Listed>, never, FileSystem.FileSystem | Path.Path>;
  /**
   * Writes into a folder which Version it holds.
   */
  readonly write: (version: Listed, folder: string) => Effect.Effect<void, LibraryUnusable | PlatformError.PlatformError, FileSystem.FileSystem | Path.Path>;
}

/**
 * Makes the record of a product's installed Versions, in a file of the given name: the JSON of the product's Version.
 */
export const versionRecord = <Listed extends Version>({ version }: Product<Listed>, name: string): VersionRecord<Listed> => {
  const RecordText = Schema.fromJsonString(version);
  const decodeRecord = Schema.decodeOption(RecordText);
  const encodeRecord = Schema.encodeEffect(RecordText);

  return {
    read: Effect.fnUntraced(function* (folder) {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const text = yield* absentWhenUnreadable(fileSystem.readFileString(path.join(folder, name)));

      return Option.flatMap(text, decodeRecord);
    }),
    write: Effect.fnUntraced(function* (installed, folder) {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const record = yield* Effect.mapError(encodeRecord(installed), (cause) => {
        return LibraryUnusable.make({
          cause,
        });
      });

      yield* fileSystem.writeFileString(path.join(folder, name), record);
    }),
  };
};
