import { Effect, Function, Option, Struct, SubscriptionRef, SynchronizedRef } from 'effect';

import { plainPath } from '#src/features/app-update/api/bundle-moves.ts';
import { beginHandOver } from '#src/features/app-update/lib/hand-over.ts';
import type { Restore } from '#src/features/app-update/lib/restore.ts';
import { inspectKept, keepOnly } from '#src/features/app-update/lib/staged-version.ts';
import { canReplace, quitFor, show, type UpdatableApp } from '#src/features/app-update/lib/updatable-app.ts';
import { orUnusable } from '#src/features/install/api/library-folders.ts';
import { attempted } from '#src/features/install/lib/fetch-attempt.ts';
import { LibraryFolder } from '#src/features/install/model/library-folder.ts';
import type { MacAppVersion } from '#src/features/version-list/model/mac-app.ts';

/**
 * Has a Version that has arrived be the one that is ready, or none where the one before it was taken back, and removes
 * that one. Nothing changes any more once that one is to take the place of the app.
 */
export const makeReady = (updatable: UpdatableApp, staged: Option.Option<MacAppVersion>) => {
  return SynchronizedRef.updateEffect(
    updatable.isLeaving,
    Effect.fnUntraced(function* (isLeaving) {
      if (!isLeaving) {
        yield* show(updatable, {
          staged,
        });
        yield* keepOnly(updatable.stored, Option.map(staged, Struct.get('version')));
      }

      return isLeaving;
    }),
  );
};

/**
 * The Version that is ready where it can take the place of the app now, none where it cannot. The place and the Version
 * are looked at again: anything may have changed either since.
 */
const readyToTake = Effect.fnUntraced(function* (updatable: UpdatableApp) {
  const { staged } = yield* SubscriptionRef.get(updatable.progress);
  const isReplaceable = yield* canReplace(updatable);

  if (Option.isNone(staged) || !isReplaceable) {
    return Option.none<MacAppVersion>();
  }

  const ready = yield* inspectKept(updatable.stored, staged.value);

  yield* show(updatable, {
    staged: ready,
  });

  return ready;
});

/**
 * Has the Version that is ready take the place of the app once it has quit, and says whether it does. Only the look at
 * that Version, which takes a moment, may be interrupted.
 */
const handOver = Effect.fnUntraced(function* (updatable: UpdatableApp, restore: Restore) {
  const ready = yield* restore(readyToTake(updatable));

  if (Option.isNone(ready)) {
    return false;
  }

  const bundle = yield* orUnusable(plainPath(updatable.bundle));

  yield* beginHandOver(updatable.settings.product, {
    bundle,
    version: ready.value.version,
  });

  return true;
});

/**
 * Hands an app over where it can be, for whoever asks, and has it quit once a change has begun, also where whoever
 * asked is gone meanwhile. The app stays open where that fails, and is told why. One that is about to quit already
 * begins no other change.
 */
export const askedHandOver = (updatable: UpdatableApp) => {
  const { folder, onFailed, quit } = updatable.settings;

  return Effect.uninterruptibleMask((restore) => {
    const handing = handOver(updatable, restore).pipe(Effect.provideServiceEffect(LibraryFolder, orUnusable(plainPath(folder))), attempted(onFailed, 'update'), Effect.catch(Function.constant(Effect.succeed(false))));

    return SynchronizedRef.updateAndGetEffect(
      updatable.isLeaving,
      Effect.fnUntraced(function* (isLeaving) {
        const leaves = isLeaving || (yield* handing);

        yield* Effect.when(quitFor(quit), Effect.succeed(leaves));

        return leaves;
      }),
    );
  });
};
