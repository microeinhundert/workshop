import { Deferred, Effect, Function, Option, Semaphore } from 'effect';

import { confirmHandOver, finishHandOver, isOnTrial } from '#src/features/app-update/lib/hand-over.ts';
import type { AppUpdateSettings } from '#src/features/app-update/model/app-update-settings.ts';
import { attempted } from '#src/features/install/lib/fetch-attempt.ts';

/**
 * Begins the trial of an app: until it has confirmed that it works, the old one may come back, so that nothing of what
 * that one needs is touched. It is over at once for an app that has nothing to confirm. One whose start could not find
 * out whether it has looks for a change to itself as it is asked.
 *
 * Asking whether it works again is of no consequence, also while the first is still answered. One that cannot be
 * answered, since the disk does not let it, may be asked again: the app goes on, and the script decides.
 */
export const beginTrial = Effect.fnUntraced(function* ({ app, onFailed, opening }: AppUpdateSettings) {
  const { failure, hasToConfirm } = opening;
  const isOver = yield* Deferred.make<void>();
  const semaphore = yield* Semaphore.make(1);

  if (!hasToConfirm && Option.isNone(failure)) {
    yield* Deferred.succeed(isOver, undefined);
  }

  /**
   * Confirms, and removes the old app then. One that cannot be removed is by the next start.
   */
  const confirmTrial = Effect.gen(function* () {
    const isInTime = yield* confirmHandOver();

    if (isInTime) {
      yield* finishHandOver().pipe(attempted(onFailed, 'update'), Effect.ignore);
      yield* Deferred.succeed(isOver, undefined);
    }

    return isInTime;
  });

  /**
   * Confirms where nothing has yet and this app has to.
   */
  const confirmOnce = Effect.gen(function* () {
    if (yield* Deferred.isDone(isOver)) {
      return true;
    }

    if (hasToConfirm || (yield* isOnTrial(app.version))) {
      return yield* confirmTrial;
    }

    // An app whose start failed and whose trial the script has ended meanwhile is told that it goes on too. That
    // holds nothing up: the script ends it in a moment, and makes the folder anew that it moves it to. A false would
    // be worse where the script is dead, since the app would close and nothing would open the old one.

    yield* Deferred.succeed(isOver, undefined);

    return true;
  });

  return {
    /**
     * Ends once the app has confirmed.
     */
    awaitConfirmed: Deferred.await(isOver),
    /**
     * Says that the app works, and whether it is the one to go on.
     */
    confirm: Effect.uninterruptible(semaphore.withPermit(confirmOnce.pipe(attempted(onFailed, 'update'), Effect.catch(Function.constant(Effect.succeed(true)))))),
  };
});
