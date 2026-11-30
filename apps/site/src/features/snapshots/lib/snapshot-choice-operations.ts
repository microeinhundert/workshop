import type { SnapshotId } from '@studio/image-search/shared/model/snapshot-id.ts';
import type { Snapshot } from '@studio/image-search/shared/model/snapshot.ts';
import { DateTime, Effect } from 'effect';

import { SnapshotChoices } from '#src/features/snapshots/model/snapshot-choice-repository.ts';
import type { SnapshotAssessment, SnapshotPreferences } from '#src/features/snapshots/model/snapshot-choices.ts';
import { requireFavoriteSnapshot } from '#src/features/snapshots/model/snapshot-favorite-rule.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';

/**
 * Saves a snapshot as a favorite with the time its licence was checked: now, since the finder's record of it comes from
 * the search the person is looking at. Saving it again refreshes the record and keeps its rating and notes.
 */
const favoriteSnapshot = Effect.fn('Snapshots.favoriteSnapshot')(function* (snapshot: Snapshot) {
  const snapshotChoices = yield* SnapshotChoices;
  const now = yield* DateTime.now;
  yield* snapshotChoices.favorite(snapshot, now);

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
    favorites: yield* snapshotChoices.favorites,
  };
});

/**
 * Rejects a snapshot, which the gallery then leaves out.
 */
const rejectSnapshot = Effect.fn('Snapshots.rejectSnapshot')(function* (id: SnapshotId) {
  const snapshotChoices = yield* SnapshotChoices;
  const now = yield* DateTime.now;
  yield* snapshotChoices.reject(id, now);

  return {
    id,
  };
});

/**
 * Takes a rejection back.
 */
const undoSnapshotRejection = Effect.fn('Snapshots.undoSnapshotRejection')(function* (id: SnapshotId) {
  const snapshotChoices = yield* SnapshotChoices;
  yield* snapshotChoices.undoRejection(id);

  return {
    id,
  };
});

/**
 * The ids of the rejected snapshots.
 */
const listSnapshotRejections = Effect.fn('Snapshots.listSnapshotRejections')(function* () {
  const snapshotChoices = yield* SnapshotChoices;

  return {
    ids: yield* snapshotChoices.rejections,
  };
});

/**
 * The saved search defaults.
 */
const readSnapshotPreferences = Effect.fn('Snapshots.readSnapshotPreferences')(function* () {
  const snapshotChoices = yield* SnapshotChoices;

  return yield* snapshotChoices.preferences;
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
 * The use cases on what a person chose of the snapshots: favorites with their rating and notes, rejections and the
 * search defaults. Each resolves the signed-in user's repository per call.
 */
export const snapshotChoiceOperations = {
  assessSnapshot,
  favoriteSnapshot,
  listFavoriteSnapshots,
  listSnapshotRejections,
  readSnapshotPreferences,
  rejectSnapshot,
  saveSnapshotPreferences,
  undoSnapshotRejection,
  unfavoriteSnapshot,
};
