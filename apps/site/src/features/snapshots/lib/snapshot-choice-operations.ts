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
const favoriteSnapshot = Effect.fn('Snapshots.favorite')(function* (snapshot: Snapshot) {
  const choices = yield* SnapshotChoices;
  const now = yield* DateTime.now;
  yield* choices.favorite(snapshot, now);

  return {
    id: snapshot.id,
  };
});

/**
 * Removes a favorite with its rating and notes.
 */
const unfavoriteSnapshot = Effect.fn('Snapshots.unfavorite')(function* (id: SnapshotId) {
  const choices = yield* SnapshotChoices;
  yield* choices.unfavorite(id);

  return {
    id,
  };
});

/**
 * Saves the rating and notes of a favorite, failing not found for a snapshot that is none.
 */
const assessSnapshot = Effect.fn('Snapshots.assess')(function* (assessment: SnapshotAssessment) {
  const choices = yield* SnapshotChoices;
  const saved = yield* choices.assess(assessment);

  return yield* domain(() => {
    return requireFavoriteSnapshot(saved);
  });
});

/**
 * The saved snapshots, newest first.
 */
const listFavoriteSnapshots = Effect.fn('Snapshots.listFavorites')(function* () {
  const choices = yield* SnapshotChoices;

  return {
    favorites: yield* choices.favorites,
  };
});

/**
 * Rejects a snapshot, which the gallery then leaves out.
 */
const rejectSnapshot = Effect.fn('Snapshots.reject')(function* (id: SnapshotId) {
  const choices = yield* SnapshotChoices;
  const now = yield* DateTime.now;
  yield* choices.reject(id, now);

  return {
    id,
  };
});

/**
 * Takes a rejection back.
 */
const undoSnapshotRejection = Effect.fn('Snapshots.undoRejection')(function* (id: SnapshotId) {
  const choices = yield* SnapshotChoices;
  yield* choices.undoRejection(id);

  return {
    id,
  };
});

/**
 * The ids of the rejected snapshots.
 */
const listSnapshotRejections = Effect.fn('Snapshots.listRejections')(function* () {
  const choices = yield* SnapshotChoices;

  return {
    ids: yield* choices.rejections,
  };
});

/**
 * The saved search defaults.
 */
const readSnapshotPreferences = Effect.fn('Snapshots.preferences')(function* () {
  const choices = yield* SnapshotChoices;

  return yield* choices.preferences;
});

/**
 * Saves the search defaults, answering them.
 */
const saveSnapshotPreferences = Effect.fn('Snapshots.savePreferences')(function* (preferences: SnapshotPreferences) {
  const choices = yield* SnapshotChoices;
  const now = yield* DateTime.now;
  yield* choices.savePreferences(preferences, now);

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
