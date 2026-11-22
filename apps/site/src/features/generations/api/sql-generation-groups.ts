import { Array, Effect, Option, Schema, Struct } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import { findAll, findOneOption } from 'effect/sql/SqlSchema';

import { generationRowKey } from '#src/features/generations/api/generation-row-key.ts';
import { recordBody, recordRow } from '#src/features/generations/api/generation-rows.ts';
import type { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import type { GroupMembershipRepository } from '#src/features/generations/model/group-membership-repository.ts';
import type { RecordDatabase } from '#src/shared/api/database/record-database.ts';
import type { UserDatabase } from '#src/shared/api/database/user-database.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import { type GenerationRef, GenerationRefSchema, RequestIdSchema, type UserId } from '#src/shared/model/identifiers.ts';

/**
 * A member's row decoded into its generation.
 */
const MemberRowSchema = Schema.Struct({
  body: Schema.fromJsonString(Generation),
});

/**
 * The group a generation's row names in its `group_id` column.
 */
const GroupColumnSchema = Schema.Struct({
  groupId: RequestIdSchema,
});

/**
 * Keeps the group memberships of one user's generations in the `group_id` column of the `generations` table, its one
 * stored place: reads the group of a generation and a group's members in the order they were created, and moves a
 * generation that is alone into a new group. A member claimed into its group names it from the start; a save never
 * changes the column.
 */
export class SqlGenerationGroups implements GroupMembershipRepository {
  readonly database: RecordDatabase;

  /**
   * Reads the group a generation belongs to, or none.
   */
  readonly groupRow = findOneOption({
    execute: (ref: typeof GenerationRefSchema.Encoded) => {
      return this.sql`SELECT group_id FROM generations WHERE ${generationRowKey(this, ref)} AND group_id IS NOT NULL`;
    },
    Request: GenerationRefSchema,
    Result: GroupColumnSchema,
  });

  /**
   * Answers the group a generation belongs to, or none when it belongs to none or does not exist.
   */
  readonly groupOf = Effect.fn('SqlGenerationGroups.groupOf')(
    {
      self: this,
    },
    function* (ref: GenerationRef) {
      const row = yield* this.groupRow(ref);

      return Option.map(row, Struct.get('groupId'));
    },
    Effect.mapError(failure),
  );

  /**
   * Reads the rows of a group's members, in the order they were created and ties in the order their rows were
   * written.
   */
  readonly memberRows = findAll({
    execute: (group: typeof GenerationRefSchema.Encoded) => {
      return this.sql`SELECT ${recordBody(this.sql)} AS body FROM generations
        WHERE user_id = ${this.userId} AND draft_id = ${group.draftId} AND group_id = ${group.requestId}
        ORDER BY created, rowid`;
    },
    Request: GenerationRefSchema,
    Result: MemberRowSchema,
  });

  /**
   * Lists a group's members, tombstones included, in the order they were created.
   */
  readonly members = Effect.fn('SqlGenerationGroups.members')(
    {
      self: this,
    },
    function* (group: GenerationRef) {
      const rows = yield* this.memberRows(group);

      return Array.map(rows, Struct.get('body'));
    },
    Effect.mapError(failure),
  );

  readonly sql: SqlClient;

  readonly userId: UserId;

  /**
   * Moves a live generation that belongs to no group into the new group and stores the group, in one atomic batch:
   * the group is stored only when the generation moved into it, so a concurrent start leaves no empty group behind.
   * Answers the group the generation belongs to afterwards, this one or the one a concurrent start moved it into,
   * or none when it is deleted or unknown.
   */
  readonly start = Effect.fn('SqlGenerationGroups.start')(
    {
      self: this,
    },
    function* (original: GenerationRef, group: GenerationGroup) {
      const row = yield* recordRow(this.userId, group);

      yield* this.database.atomically([
        this.sql`UPDATE generations SET group_id = ${row.requestId}, is_listed = 0
          WHERE ${generationRowKey(this, original)} AND kind = 'generation' AND status <> 'Deleted' AND group_id IS NULL`,
        this.sql`INSERT INTO generations (user_id, draft_id, request_id, kind, status, is_listed, created, body)
          SELECT ${row.userId}, ${row.draftId}, ${row.requestId}, ${row.kind}, ${row.status}, ${row.isListed}, ${row.created}, ${row.body}
          WHERE EXISTS (SELECT 1 FROM generations WHERE ${generationRowKey(this, original)} AND group_id = ${row.requestId})`,
      ]);

      return yield* this.groupOf(original);
    },
    Effect.mapError(failure),
  );

  /**
   * Keeps the group memberships of the given user's database.
   */
  constructor({ database, userId }: UserDatabase) {
    this.database = database;
    this.sql = database.sql;
    this.userId = userId;
  }
}
