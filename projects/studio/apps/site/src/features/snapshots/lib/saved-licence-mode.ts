import { Effect } from 'effect';

import { snapshotChoiceOperations } from '#src/features/snapshots/lib/snapshot-choice-operations.ts';

/**
 * The licence mode the signed-in user saved with their search defaults. Every use case that checks a snapshot's rights
 * for a model reads it here, so no caller names a mode and none can relax it.
 */
export const savedLicenceMode = Effect.gen(function* () {
  const { licenceMode } = yield* snapshotChoiceOperations.readSnapshotPreferences();

  return licenceMode;
});
