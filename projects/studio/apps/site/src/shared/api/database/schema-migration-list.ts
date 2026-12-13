import type { Effect } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import type { Statement } from 'effect/sql/Statement';

import { recordsMigration } from '#src/shared/api/migrations/0001-records.ts';
import { favoritesMigration } from '#src/shared/api/migrations/0002-favorites.ts';
import { groupsMigration } from '#src/shared/api/migrations/0003-groups.ts';
import { r2CopyProgressMigration } from '#src/shared/api/migrations/0004-r2-copy-progress.ts';
import { dropR2CopyProgressMigration } from '#src/shared/api/migrations/0005-drop-r2-copy-progress.ts';
import { newestFirstListingsMigration } from '#src/shared/api/migrations/0006-newest-first-listings.ts';
import { correctionAttemptsMigration } from '#src/shared/api/migrations/0007-correction-attempts.ts';
import { imageAndGroupListingsMigration } from '#src/shared/api/migrations/0008-image-and-group-listings.ts';
import { snapshotChoicesMigration } from '#src/shared/api/migrations/0009-snapshot-choices.ts';
import { snapshotCollectionsMigration } from '#src/shared/api/migrations/0010-snapshot-collections.ts';
import { projectionSubmissionTimesMigration } from '#src/shared/api/migrations/0011-projection-submission-times.ts';
import { flux31ResolutionsMigration } from '#src/shared/api/migrations/0012-flux-3-1-resolutions.ts';
import { promptsWithoutLayoutLineMigration } from '#src/shared/api/migrations/0013-prompts-without-layout-line.ts';
import { walkThroughOnlyMigration } from '#src/shared/api/migrations/0014-walk-through-only.ts';
import { claimTimesMigration } from '#src/shared/api/migrations/0015-claim-times.ts';
import { draftHoldsMigration } from '#src/shared/api/migrations/0016-draft-holds.ts';
import type { Migration } from '#src/shared/model/schema-migrations.ts';

/**
 * One migration of the code: its number and name, and the statements it applies, built on the database's SQL client.
 */
export interface MigrationModule extends Migration {
  readonly statements: Effect.Effect<readonly Statement<unknown>[], never, SqlClient>;
}

/**
 * Every migration of the code in order. An applied migration is never edited; a schema change appends a new one with
 * the next number.
 */
export const SCHEMA_MIGRATIONS: readonly MigrationModule[] = [
  {
    id: 1,
    name: 'records',
    statements: recordsMigration,
  },
  {
    id: 2,
    name: 'favorites',
    statements: favoritesMigration,
  },
  {
    id: 3,
    name: 'groups',
    statements: groupsMigration,
  },
  {
    id: 4,
    name: 'r2-copy-progress',
    statements: r2CopyProgressMigration,
  },
  {
    id: 5,
    name: 'drop-r2-copy-progress',
    statements: dropR2CopyProgressMigration,
  },
  {
    id: 6,
    name: 'newest-first-listings',
    statements: newestFirstListingsMigration,
  },
  {
    id: 7,
    name: 'correction-attempts',
    statements: correctionAttemptsMigration,
  },
  {
    id: 8,
    name: 'image-and-group-listings',
    statements: imageAndGroupListingsMigration,
  },
  {
    id: 9,
    name: 'snapshot-choices',
    statements: snapshotChoicesMigration,
  },
  {
    id: 10,
    name: 'snapshot-collections',
    statements: snapshotCollectionsMigration,
  },
  {
    id: 11,
    name: 'projection-submission-times',
    statements: projectionSubmissionTimesMigration,
  },
  {
    id: 12,
    name: 'flux-3-1-resolutions',
    statements: flux31ResolutionsMigration,
  },
  {
    id: 13,
    name: 'prompts-without-layout-line',
    statements: promptsWithoutLayoutLineMigration,
  },
  {
    id: 14,
    name: 'walk-through-only',
    statements: walkThroughOnlyMigration,
  },
  {
    id: 15,
    name: 'claim-times',
    statements: claimTimesMigration,
  },
  {
    id: 16,
    name: 'draft-holds',
    statements: draftHoldsMigration,
  },
];
