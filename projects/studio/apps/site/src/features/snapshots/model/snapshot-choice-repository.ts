import type { Snapshot, SnapshotId } from '@microeinhundert/studio-image-search';
import { Context, type DateTime, type Option } from 'effect';

import type { SnapshotAssessment, SnapshotFavorite, SnapshotPreferences, SnapshotRejectionChoice } from '#src/features/snapshots/model/snapshot-choices.ts';
import type { Operation } from '#src/shared/model/operation.ts';

/**
 * The newest favorites of the user, at most the limit asked for, and how many favorites the user has in all.
 */
export interface NewestFavorites {
  readonly count: number;
  readonly favorites: readonly SnapshotFavorite[];
}

/**
 * Port that keeps what the signed-in user chose of the Snapshot Finder's snapshots, never their bytes:
 * - a favorite is saved with the finder's record of the snapshot and the time its licence was checked; saving it again
 *   refreshes the record and the check, and keeps its first save time, its rating and its notes; a new one is not saved
 *   while the user keeps `MAX_FAVORITES`, which the save answers with `false`;
 * - the newest favorites are read up to a limit, with the count of all of them;
 * - a rating and notes are saved on a favorite, answering the favorite, or none for a snapshot that is none;
 * - a rejection and its undo are one choice with the time of its press, by which the later press wins in whatever order
 *   the saves arrive; the save answers whether the snapshot is rejected as it left it, or none when it kept no choice
 *   because the user keeps `MAX_REJECTIONS` rejected snapshots (for a rejection) or as many rows of taken-back
 *   rejections (for an undo of a snapshot without a row), and forgets the user's taken-back rejections older than
 *   `UNDONE_REJECTION_KEPT` at the given time;
 * - the search defaults are saved whole.
 * Every write is one idempotent statement, so a repeated or interrupted save leaves one consistent state.
 */
export interface SnapshotChoiceRepository {
  readonly assess: (assessment: SnapshotAssessment) => Operation<Option.Option<SnapshotFavorite>>;
  readonly favorite: (snapshot: Snapshot, now: DateTime.Utc) => Operation<boolean>;
  readonly listFavorites: Operation<readonly SnapshotFavorite[]>;
  readonly listRejections: Operation<readonly SnapshotId[]>;
  readonly newestFavorites: (limit: number) => Operation<NewestFavorites>;
  readonly readPreferences: Operation<SnapshotPreferences>;
  readonly savePreferences: (preferences: SnapshotPreferences, now: DateTime.Utc) => Operation<void>;
  readonly setRejection: (choice: SnapshotRejectionChoice, now: DateTime.Utc) => Operation<Option.Option<boolean>>;
  readonly unfavorite: (id: SnapshotId) => Operation<void>;
}

/**
 * The signed-in user's snapshot choices. Request-scoped: each request provides the one bound to its own user, so use
 * cases resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class SnapshotChoices extends Context.Service<SnapshotChoices, SnapshotChoiceRepository>()('@microeinhundert/studio-site/features/snapshots/model/snapshot-choice-repository/SnapshotChoices') {}
