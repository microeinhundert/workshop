import { absentWhenMissing, writeFileAtomic } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, Function, Option, Path, Schema } from 'effect';

import { libraryFolders } from '#src/features/install/api/library-folders.ts';
import { diskReason } from '#src/features/install/model/disk-reason.ts';
import { ListSequence } from '#src/features/version-list/model/version-list.ts';

/**
 * What the file about the last accepted list holds.
 */
const AcceptedList = Schema.fromJsonString(
  Schema.Struct({
    sequence: ListSequence,
  }),
);

/**
 * Reads what the file holds.
 */
const decodeAccepted = Schema.decodeEffect(AcceptedList);

/**
 * Writes what the file holds.
 */
const encodeAccepted = Schema.encodeEffect(AcceptedList);

/**
 * The highest number of a list this folder has accepted, 0 where it has accepted
 * none. It is 0 too where the file cannot be read, which is a line in the log: nobody
 * is kept from the product by a damaged file, and the next list writes it anew.
 */
export const readAcceptedSequence = Effect.fn('readAcceptedSequence')(
  function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const { acceptedList } = yield* libraryFolders;
    const text = yield* absentWhenMissing(fileSystem.readFileString(acceptedList));

    return yield* Option.match(text, {
      onNone: Function.constant(Effect.succeed(0)),
      onSome: Effect.fnUntraced(function* (content) {
        const { sequence } = yield* decodeAccepted(content);

        return sequence;
      }),
    });
  },
  Effect.catch((error) => {
    return Effect.logWarning('accepted_list_not_read').pipe(
      Effect.annotateLogs({
        reason: diskReason(error),
      }),
      Effect.as(0),
    );
  }),
);

/**
 * Keeps the number of a list that is accepted now. Nobody is kept from
 * the product because it could not, so that is a line in the log.
 */
export const keepAcceptedSequence = Effect.fn('keepAcceptedSequence')(
  function* (sequence: number) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const { acceptedList } = yield* libraryFolders;

    const text = yield* encodeAccepted({
      sequence,
    });

    yield* fileSystem.makeDirectory(path.dirname(acceptedList), {
      recursive: true,
    });
    yield* writeFileAtomic(acceptedList, text);
  },
  Effect.catch((error) => {
    return Effect.logWarning('accepted_list_not_kept').pipe(
      Effect.annotateLogs({
        reason: diskReason(error),
      }),
    );
  }),
);
