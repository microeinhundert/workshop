import { Array, Effect, FileSystem, Schema, String } from 'effect';

import { SavedDocumentSchema } from '#src/features/comparing/model/saved-documents.ts';
import { CommandRefused } from '#src/shared/model/command-failures.ts';

/**
 * Reads the lines of a saved list.
 */
const decodeLines = Schema.decodeEffect(Schema.Array(Schema.fromJsonString(SavedDocumentSchema)));

/**
 * The documents of a collection, from the file that the tool `db_list` saved. An empty file is an empty collection.
 */
export const savedList = Effect.fn('savedList')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const text = yield* fileSystem.readFileString(file).pipe(
    Effect.mapError((cause) => {
      return CommandRefused.make({
        cause,
        message: `${file} cannot be read: ${cause.message}`,
      });
    }),
  );

  return yield* decodeLines(Array.filter(String.split(text, '\n'), String.isNonEmpty)).pipe(
    Effect.mapError((cause) => {
      return CommandRefused.make({
        cause,
        message: `${file} is no list of documents. Save it with db_list and as_file. ${cause.message}`,
      });
    }),
  );
});
