import { Effect, Option } from 'effect';

import { beginRecord, claimRecord, clearAside, dropRecord, findHandOver, handOverPlaces, type HandOverRecord } from '#src/features/app-update/api/hand-over-record.ts';
import { startHandOver } from '#src/features/app-update/api/hand-over-start.ts';
import { orUnusable } from '#src/features/install/api/library-folders.ts';
import type { MacAppProduct } from '#src/features/version-list/model/mac-app.ts';
import type { VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * Has a kept Version take the place of the app once this process has ended, which has to end then. The app opens again
 * by itself, whichever of the two it is. It is not interrupted: a record is there only where its script runs.
 */
export const beginHandOver = Effect.fn('beginHandOver')(
  function* ({ bundle }: MacAppProduct, record: HandOverRecord) {
    const places = yield* handOverPlaces(bundle, record);

    yield* beginRecord(record);
    yield* Effect.onError(startHandOver(places), () => {
      return Effect.ignore(dropRecord());
    });
  },
  orUnusable,
  Effect.uninterruptible,
);

/**
 * Whether a change to the app of this Version waits for it to confirm.
 */
export const isOnTrial = Effect.fn('isOnTrial')(function* (running: VersionNumber) {
  const begun = yield* findHandOver();

  return Option.exists(begun, ({ stage, version }) => {
    return stage === 'trial' && version === running;
  });
}, orUnusable);

/**
 * Says that the new app works, and whether it could: where the script has decided before, it puts the old app back, and
 * this one has to end.
 */
export const confirmHandOver = Effect.fn('confirmHandOver')(function* () {
  return yield* claimRecord('trial', 'confirmed');
}, orUnusable);

/**
 * Removes the old app once the new one has confirmed. The record goes last, so that the next start finds a removal that
 * was cut short.
 */
export const finishHandOver = Effect.fn('finishHandOver')(function* () {
  yield* clearAside();
  yield* dropRecord();
}, orUnusable);
