import { Array, Effect, Option, Schema, Struct } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import { findAll, findOneOption } from 'effect/sql/SqlSchema';

import { recordBody, recordRow } from '#src/features/generations/api/generation-rows.ts';
import type { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import type { RecordDatabase } from '#src/shared/api/database/record-database.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import { type GenerationRef, GenerationRefSchema, IdentifierSchema } from '#src/shared/model/identifiers.ts';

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
  groupId: IdentifierSchema,
});

/**
 * Keeps the group memberships of one user's generations in the `group_id` column of the `generations` table, its one
 * stored place: reads a group's members in the order they were created and moves a generation that is alone into a new
 * group. A member claimed into its group names it from the start; a save never changes the column.
 */
export class SqlGenerationGroups {
  readonly database: RecordDatabase;

  /**
   * Reads the group a generation belongs to, or none.
   */
  readonly groupRow = findOneOption({
    execute: (ref: typeof GenerationRefSchema.Encoded) => {
      return this.sql`SELECT group_id FROM generations WHERE ${this.keyOf(ref)} AND group_id IS NOT NULL`;
    },
    Request: GenerationRefSchema,
    Result: GroupColumnSchema,
  });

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

  readonly userId: string;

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
          WHERE ${this.keyOf(original)} AND kind = 'generation' AND status <> 'Deleted' AND group_id IS NULL`,
        this.sql`INSERT INTO generations (user_id, draft_id, request_id, kind, status, is_listed, created, body)
          SELECT ${row.userId}, ${row.draftId}, ${row.requestId}, ${row.kind}, ${row.status}, ${row.isListed}, ${row.created}, ${row.body}
          WHERE EXISTS (SELECT 1 FROM generations WHERE ${this.keyOf(original)} AND group_id = ${row.requestId})`,
      ]);

      const joined = yield* this.groupRow(original);

      return Option.map(joined, Struct.get('groupId'));
    },
    Effect.mapError(failure),
  );

  /**
   * Keeps the given user's group memberships in the given database.
   */
  constructor(database: RecordDatabase, userId: string) {
    this.database = database;
    this.sql = database.sql;
    this.userId = userId;
  }

  /**
   * The condition that selects the user's row under a key.
   */
  keyOf(ref: typeof GenerationRefSchema.Encoded) {
    return this.sql`user_id = ${this.userId} AND draft_id = ${ref.draftId} AND request_id = ${ref.requestId}`;
  }
}
