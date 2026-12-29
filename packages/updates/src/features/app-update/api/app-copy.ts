import { PROCESS_GRACE } from '@microeinhundert/effect-kit';
import { Duration, Effect, FileSystem, Function, Path } from 'effect';
import { ChildProcess } from 'effect/process';

import { runSystem } from '#src/features/app-update/api/system-run.ts';
import { HandOverMeans } from '#src/features/app-update/model/hand-over-means.ts';
import { clearFolder, orLeft } from '#src/features/install/api/library-clearing.ts';
import { libraryFolders, orUnusable } from '#src/features/install/api/library-folders.ts';
import { diskReason } from '#src/features/install/model/disk-reason.ts';

/**
 * How long copying an app may take, also from a slow disk.
 */
const COPYING_DEADLINE = Duration.minutes(10);

/**
 * Copies an app into the folder of the update, under the name it is to have, and gives where
 * the copy lies. It is made in a folder that nothing else uses, so that no look for a newer
 * Version, which clears what it unpacks into, ever takes a copy away that is still being made.
 */
export const copyApp = Effect.fn('copyApp')(function* (bundle: string, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { copier } = yield* HandOverMeans;
  const { moving } = yield* libraryFolders;
  const copy = path.join(moving, name);

  yield* clearFolder(moving);
  yield* fileSystem.makeDirectory(moving, {
    recursive: true,
  });

  const copying = ChildProcess.make(copier.program, [...copier.options, bundle, copy], {
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });

  yield* runSystem(copying, COPYING_DEADLINE);

  return copy;
}, orUnusable);

/**
 * What a copy says that has not taken its place, since something lies there.
 */
const notPlaced = Function.constant(Effect.succeed(false));

/**
 * Puts the copy of an app into the folder it is to lie in, in one step, so that no half of one is ever there, and says
 * whether it lies there: it does not where something else has got there first, which is looked for right before, since
 * a rename takes the place of an empty folder. The folder is made where it is not there.
 */
export const placeCopy = Effect.fn('placeCopy')(function* (copy: string, place: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.makeDirectory(path.dirname(place), {
    recursive: true,
  });
  const isTaken = yield* fileSystem.exists(place);

  if (isTaken) {
    return false;
  }

  return yield* fileSystem.rename(copy, place).pipe(
    Effect.as(true),
    Effect.catchReasons('PlatformError', {
      AlreadyExists: notPlaced,
      DirectoryNotEmpty: notPlaced,
    }),
  );
}, orUnusable);

/**
 * Takes the copy of an app out of the folder it was put into. The log says so where it has to stay there.
 */
export const takeBackCopy = Effect.fn('takeBackCopy')(
  function* (copy: string, place: string) {
    const fileSystem = yield* FileSystem.FileSystem;

    yield* fileSystem.rename(place, copy);
  },
  Effect.catch((error) => {
    return Effect.logWarning('moved_copy_left').pipe(
      Effect.annotateLogs({
        reason: diskReason(error),
      }),
    );
  }),
);

/**
 * Removes what is left of a copy that did not take its place. Run
 * it only where no app moves: after a move, or as the app starts.
 */
export const clearCopy = Effect.fn('clearCopy')(function* () {
  const { moving } = yield* libraryFolders;

  yield* clearFolder(moving);
}, orLeft);
