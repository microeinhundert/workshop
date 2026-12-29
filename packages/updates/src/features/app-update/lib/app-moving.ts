import { Effect, Exit, FileSystem, Function, Option, Path, SynchronizedRef, Tuple } from 'effect';

import { clearCopy, copyApp, placeCopy, takeBackCopy } from '#src/features/app-update/api/app-copy.ts';
import { startReopening } from '#src/features/app-update/api/hand-over-start.ts';
import type { Restore } from '#src/features/app-update/lib/restore.ts';
import { lookAtPlace, quitFor, show, type UpdatableApp } from '#src/features/app-update/lib/updatable-app.ts';
import { CopyDiffers } from '#src/features/app-update/model/app-update-failures.ts';
import type { MoveOutcome } from '#src/features/app-update/model/app-update.ts';
import { MOVED_WORD } from '#src/features/app-update/model/moved-word.ts';
import { orUnusable } from '#src/features/install/api/library-folders.ts';
import { attempted } from '#src/features/install/lib/fetch-attempt.ts';
import { LibraryUnusable } from '#src/features/install/model/install-failures.ts';
import { LibraryFolder } from '#src/features/install/model/library-folder.ts';
import { AppSeal } from '#src/shared/api/app-seal.ts';

/**
 * Checks that the copy of an app is whole and is the app that runs. The copy lacks the mark of a download, so macOS
 * does not look at it as at an app somebody downloaded: only what a person has opened already may take that way.
 */
const checkCopy = Effect.fnUntraced(
  function* (bundle: string, copy: string) {
    const appSeal = yield* AppSeal;

    yield* appSeal.check(copy);

    const [running, copied] = yield* Effect.all([appSeal.codeHashOf(bundle), appSeal.codeHashOf(copy)], {
      concurrency: 'unbounded',
    });

    if (running !== copied) {
      return yield* LibraryUnusable.make({
        cause: CopyDiffers.make({}),
      });
    }
  },
  Effect.catchTag(['SealBroken', 'SealUnchecked'], (cause) => {
    return Effect.fail(
      LibraryUnusable.make({
        cause,
      }),
    );
  }),
);

/**
 * The path the app would have where it can be replaced, looked at anew,
 * since anything may have changed since; none where there is no such place.
 */
const findDestination = Effect.fnUntraced(function* (updatable: UpdatableApp) {
  const { applications, product } = updatable.settings;
  const path = yield* Path.Path;
  const { newPlace } = yield* lookAtPlace(updatable);

  return Option.zipWith(applications, newPlace, (folders, place) => {
    return path.join(folders[place], product.bundle);
  });
});

/**
 * Has a copy take its place and open there once this app has quit, unless something has got there
 * while it was made. The copy is told that it has moved, since only then it can say what became
 * of this app. It is taken back where nothing would open it, so that the person can try again.
 */
const openThere = Effect.fnUntraced(function* (copy: string, place: string) {
  const isPlaced = yield* placeCopy(copy, place);

  if (!isPlaced) {
    return 'taken';
  }

  yield* Effect.onError(startReopening(place, [MOVED_WORD]), () => {
    return takeBackCopy(copy, place);
  });

  return 'moved';
});

/**
 * Puts a checked copy of an app at a path where nothing is, and has it open there.
 * Only the copying and the look at the copy, which take a while, may be interrupted.
 */
const copyTo = Effect.fnUntraced(
  function* ({ bundle, settings }: UpdatableApp, place: string, restore: Restore) {
    const copying = copyApp(bundle, settings.product.bundle).pipe(
      Effect.tap((made) => {
        return checkCopy(bundle, made);
      }),
    );

    const copy = yield* restore(copying);

    return yield* openThere(copy, place);
  },
  (copying) => {
    return Effect.ensuring(copying, clearCopy());
  },
);

/**
 * Copies the app to where it can be replaced. The app that runs is never removed: a disk image takes no changes, and
 * of an app it opened from a place of its own macOS does not say where it lies.
 */
const moveApp = Effect.fnUntraced(function* (updatable: UpdatableApp, restore: Restore) {
  const fileSystem = yield* FileSystem.FileSystem;
  const destination = yield* restore(findDestination(updatable));

  if (Option.isNone(destination)) {
    return 'failed';
  }

  const isTaken = yield* orUnusable(fileSystem.exists(destination.value));

  if (isTaken) {
    return 'taken';
  }

  return yield* copyTo(updatable, destination.value, restore);
});

/**
 * Shows that an app moves for as long as it does, and until it has quit where it has moved.
 */
const showingMove = (updatable: UpdatableApp) => {
  return <Requirements>(moving: Effect.Effect<MoveOutcome, never, Requirements>) => {
    return show(updatable, {
      isMoving: true,
    }).pipe(
      Effect.andThen(moving),
      Effect.onExit((exit) => {
        return show(updatable, {
          isMoving: Exit.isSuccess(exit) && exit.value === 'moved',
        });
      }),
    );
  };
};

/**
 * Moves an app to where it can be replaced, for whoever asks, and has it quit once it has. The app stays open where
 * that fails, and is told why. One that is about to quit for another moves no more.
 */
export const askedMove = (updatable: UpdatableApp) => {
  const { folder, onFailed, quit } = updatable.settings;

  return Effect.uninterruptibleMask((restore) => {
    const moving = moveApp(updatable, restore).pipe(Effect.provideService(LibraryFolder, folder), attempted(onFailed, 'update'), Effect.catch(Function.constant(Effect.succeed<MoveOutcome>('failed'))), showingMove(updatable));

    return SynchronizedRef.modifyEffect(
      updatable.isLeaving,
      Effect.fnUntraced(function* (isLeaving) {
        const outcome: MoveOutcome = isLeaving ? 'moved' : yield* moving;
        const leaves = outcome === 'moved';

        yield* Effect.when(quitFor(quit), Effect.succeed(leaves));

        return Tuple.make(outcome, leaves);
      }),
    );
  });
};
