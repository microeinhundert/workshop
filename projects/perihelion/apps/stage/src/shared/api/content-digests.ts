import { Array, Effect, FileSystem, HashMap, Path, pipe, String, Tuple } from 'effect';
import { Digest } from 'effect/crypto';

import type { ContentDigests } from '#src/shared/model/content-digests.ts';
import { ContentUnreadable } from '#src/shared/model/content-failures.ts';

/**
 * How many files are read at once.
 */
const READS_AT_ONCE = 8;

/**
 * The files a run of the Generator lists as saved, by their paths below `Content/`: one on each line of its list.
 */
const listedFiles = Effect.fnUntraced(function* (list: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString(list);

  return pipe(String.split(text, '\n'), Array.filter(String.isNonEmpty));
});

/**
 * The SHA-256 digest of each of the files below a folder, by its path below the folder.
 */
const digestsOf = Effect.fnUntraced(function* (folder: string, files: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const digest = yield* Digest.Digest;

  const digests = yield* Effect.forEach(
    files,
    Effect.fnUntraced(function* (file) {
      const bytes = yield* fileSystem.readFile(path.join(folder, file));
      const hex = yield* digest.digestHex(Digest.sha256, bytes);

      return Tuple.make(file, hex);
    }),
    {
      concurrency: READS_AT_ONCE,
    },
  );

  const byFile: ContentDigests = HashMap.fromIterable(digests);

  return byFile;
});

/**
 * Removes an earlier run's list of the files it saved, before a run that writes its own: a run that writes none then
 * fails {@link savedDigests} rather than passing on the earlier run's. Fails with `ContentUnreadable`, naming the list
 * and the cause, where it is there and cannot be removed.
 */
export const forgetSavedList = Effect.fn('forgetSavedList')(function* (list: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem
    .remove(list, {
      force: true,
    })
    .pipe(
      Effect.mapError((cause) => {
        return ContentUnreadable.make({
          message: `An earlier run's list of the files it saved, ${list}, could not be removed before the run: ${cause.message}`,
        });
      }),
    );
});

/**
 * The SHA-256 digest of every file a run of the Generator saved into `Content/`, by its path below the folder, as the
 * run's list names them (`-SavedList=`): a file an earlier run left there is not among them. Fails with
 * `ContentUnreadable`, naming the list or the folder and the cause, where the list or a file it names cannot be read,
 * as where the run wrote no list.
 */
export const savedDigests = Effect.fn('savedDigests')(function* (content: string, list: string) {
  const files = yield* listedFiles(list).pipe(
    Effect.mapError((cause) => {
      return ContentUnreadable.make({
        message: `The Generator's list of the files it saved, ${list}, could not be read: ${cause.message}`,
      });
    }),
  );

  return yield* digestsOf(content, files).pipe(
    Effect.mapError((cause) => {
      return ContentUnreadable.make({
        message: `The content in ${content} could not be read: ${cause.message}`,
      });
    }),
  );
});
