import { absentWhenMissing, writeFileAtomic } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, Function, Option, Path, Schema } from 'effect';

import { libraryFolders } from '#src/features/install/api/library-folders.ts';
import { diskReason } from '#src/features/install/model/disk-reason.ts';
import { EMPTY_HISTORY, VersionHistory } from '#src/features/install/model/version-history.ts';

/**
 * What the file of a history holds.
 */
const HistoryText = Schema.fromJsonString(VersionHistory);

/**
 * Reads what the file holds.
 */
const decodeHistory = Schema.decodeEffect(HistoryText);

/**
 * Writes what the file holds.
 */
const encodeHistory = Schema.encodeEffect(HistoryText);

/**
 * What is known of the Versions of an installation. Nothing is where there is no file,
 * since the Versions an app installed before it kept a history have none, nor where the
 * file cannot be read, which is a line in the log: the Versions are used all the same.
 */
export const readHistory = Effect.fn('readHistory')(
  function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const { history } = yield* libraryFolders;
    const text = yield* absentWhenMissing(fileSystem.readFileString(history));

    return yield* Option.match(text, {
      onNone: Function.constant(Effect.succeed(EMPTY_HISTORY)),
      onSome: decodeHistory,
    });
  },
  Effect.catch((error) => {
    return Effect.logWarning('version_history_not_read').pipe(
      Effect.annotateLogs({
        reason: diskReason(error),
      }),
      Effect.as(EMPTY_HISTORY),
    );
  }),
);

/**
 * Keeps what is known of the Versions of an installation, and says whether it could.
 * Nobody is kept from the product because it could not, so that is a line in the log.
 */
export const keepHistory = Effect.fn('keepHistory')(
  function* (known: VersionHistory) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const { history } = yield* libraryFolders;
    const text = yield* encodeHistory(known);

    yield* fileSystem.makeDirectory(path.dirname(history), {
      recursive: true,
    });
    yield* writeFileAtomic(history, text);

    return true;
  },
  Effect.catch((error) => {
    return Effect.logWarning('version_history_not_kept').pipe(
      Effect.annotateLogs({
        reason: diskReason(error),
      }),
      Effect.as(false),
    );
  }),
);
