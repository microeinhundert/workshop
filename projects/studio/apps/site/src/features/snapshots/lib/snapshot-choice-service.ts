import type { Snapshot, SnapshotId } from '@microeinhundert/studio-image-search';
import { Context, DateTime, Effect, Layer } from 'effect';

import { SnapshotChoices } from '#src/features/snapshots/model/snapshot-choice-repository.ts';
import type { SnapshotAssessment, SnapshotPreferences, SnapshotRejectionChoice } from '#src/features/snapshots/model/snapshot-choices.ts';
import { requireFavoriteSnapshot, requireRoomForFavorite } from '#src/features/snapshots/model/snapshot-favorite-rule.ts';
import { pressedBy, requireKeptRejection } from '#src/features/snapshots/model/snapshot-rejection-rule.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';

/**
 * Saves a snapshot as a favorite with the time its licence was checked: now, since the finder's record of it comes from
 * the search the person is looking at. Saving it again refreshes the record and keeps its rating and notes. A new one
 * is refused with a validation failure while the person keeps the most there may be.
 */
const favoriteSnapshot = Effect.fn('Snapshots.favoriteSnapshot')(function* (snapshot: Snapshot) {
  const snapshotChoices = yield* SnapshotChoices;
  const now = yield* DateTime.now;
  const isSaved = yield* snapshotChoices.favorite(snapshot, now);

  yield* domain(() => {
    return requireRoomForFavorite(isSaved);
  });

  return {
    id: snapshot.id,
  };
});

/**
 * Removes a favorite with its rating and notes.
 */
const unfavoriteSnapshot = Effect.fn('Snapshots.unfavoriteSnapshot')(function* (id: SnapshotId) {
  const snapshotChoices = yield* SnapshotChoices;
  yield* snapshotChoices.unfavorite(id);

  return {
    id,
  };
});

/**
 * Saves the rating and notes of a favorite, failing not found for a snapshot that is none.
 */
const assessSnapshot = Effect.fn('Snapshots.assessSnapshot')(function* (assessment: SnapshotAssessment) {
  const snapshotChoices = yield* SnapshotChoices;
  const saved = yield* snapshotChoices.assess(assessment);

  return yield* domain(() => {
    return requireFavoriteSnapshot(saved);
  });
});

/**
 * The saved snapshots, newest first.
 */
const listFavoriteSnapshots = Effect.fn('Snapshots.listFavoriteSnapshots')(function* () {
  const snapshotChoices = yield* SnapshotChoices;

  return {
    favorites: yield* snapshotChoices.listFavorites,
  };
});

/**
 * Rejects a snapshot or takes its rejection back, as of the time of the press the choice carries, which the later press
 * wins whatever order the saves arrive in; a press stamped more than a few minutes ahead of the server's clock
 * counts as pressed now (`pressedBy`). It answers the state the save left, which is the later press's, and refuses a
 * new rejection with a validation failure while the person keeps the most there may be. The gallery leaves a rejected
 * snapshot out.
 */
const setSnapshotRejection = Effect.fn('Snapshots.setSnapshotRejection')(function* (choice: SnapshotRejectionChoice) {
  const snapshotChoices = yield* SnapshotChoices;
  const now = yield* DateTime.now;
  const stored = yield* snapshotChoices.setRejection(pressedBy(choice, now), now);

  const isRejected = yield* domain(() => {
    return requireKeptRejection(stored, choice);
  });

  return {
    id: choice.id,
    isRejected,
  };
});

/**
 * The ids of the rejected snapshots.
 */
const listSnapshotRejections = Effect.fn('Snapshots.listSnapshotRejections')(function* () {
  const snapshotChoices = yield* SnapshotChoices;

  return {
    ids: yield* snapshotChoices.listRejections,
  };
});

/**
 * The saved search defaults.
 */
const readSnapshotPreferences = Effect.fn('Snapshots.readSnapshotPreferences')(function* () {
  const snapshotChoices = yield* SnapshotChoices;

  return yield* snapshotChoices.readPreferences;
});

/**
 * Saves the search defaults, answering them.
 */
const saveSnapshotPreferences = Effect.fn('Snapshots.saveSnapshotPreferences')(function* (preferences: SnapshotPreferences) {
  const snapshotChoices = yield* SnapshotChoices;
  const now = yield* DateTime.now;
  yield* snapshotChoices.savePreferences(preferences, now);

  return preferences;
});

/**
 * The licence mode the signed-in user saved with their search defaults. Every use case that checks a snapshot's rights
 * for a model reads it here, so no caller names a mode and none can relax it.
 */
const licenceMode = Effect.gen(function* () {
  const preferences = yield* readSnapshotPreferences();

  return preferences.licenceMode;
});

/**
 * Builds the use cases, which hold no collaborator: the signed-in user's repository is resolved per call.
 */
const make = Effect.succeed({
  assessSnapshot,
  favoriteSnapshot,
  licenceMode,
  listFavoriteSnapshots,
  listSnapshotRejections,
  readSnapshotPreferences,
  saveSnapshotPreferences,
  setSnapshotRejection,
  unfavoriteSnapshot,
});

/**
 * The use cases on what a person chose of the snapshots: favorites with their rating and notes, rejections and the
 * search defaults. Each resolves the signed-in user's repository per call.
 */
export class SnapshotChoiceService extends Context.Service<SnapshotChoiceService>()('@microeinhundert/studio-site/features/snapshots/lib/snapshot-choice-service/SnapshotChoiceService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
