import { Array, DateTime, Effect, Option, Schema, Struct } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import { findAll, findOneOption } from 'effect/sql/SqlSchema';

import { generationRowKey } from '#src/features/generations/api/generation-row-key.ts';
import { recordBody, recordRow } from '#src/features/generations/api/generation-rows.ts';
import type { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import type { GroupMembershipRepository } from '#src/features/generations/model/group-membership-repository.ts';
import { ListedMember } from '#src/features/generations/model/listed-member.ts';
import { liveGenerationRows } from '#src/shared/api/database/live-generation-rows.ts';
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
 * generation that is alone into a new group together with the member that joins it. A member claimed into its group
 * names it from the start; a save never changes the column.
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
   * The statement that selects a group's member rows. The index `generations_group_members` (user, draft, group,
   * creation time) answers its filter and its order, so a poll reads the group's rows only and sorts none.
   */
  readonly memberSelection = (group: typeof GenerationRefSchema.Encoded) => {
    return this.sql`SELECT json_remove(${recordBody(this.sql)}, '$.input', '$.submittedPrompt') AS body FROM generations
        WHERE user_id = ${this.userId} AND draft_id = ${group.draftId} AND group_id = ${group.requestId}
        ORDER BY created, rowid`;
  };

  /**
   * Reads the rows of a group's members, in the order they were created and ties in the order their rows were
   * written, each without the input and prompt it was submitted with: a group shows neither of a member, and the two
   * are most of a body, which every poll of the group would otherwise read for every member.
   */
  readonly memberRows = findAll({
    execute: this.memberSelection,
    Request: GenerationRefSchema,
    Result: MemberRowSchema,
  });

  /**
   * Lists a group's members, tombstones included, in the order they were created, each as it stands now
   * (`Generation.abandoned`) and without its input and submitted prompt, as `ListedMember`s, which have no way to be
   * saved.
   */
  readonly members = Effect.fn('SqlGenerationGroups.members')(
    {
      self: this,
    },
    function* (group: GenerationRef) {
      const rows = yield* this.memberRows(group);
      const now = yield* DateTime.now;

      return Array.map(rows, ({ body }) => {
        return ListedMember.of(body.abandoned(now));
      });
    },
    Effect.mapError(failure),
  );

  readonly sql: SqlClient;

  readonly userId: UserId;

  /**
   * Moves a live generation that belongs to no group into the new group, stores the group and claims the member that
   * joins it beside the generation, in one atomic batch: the generation moves only while no record holds the member's
   * key, and the group and the member are stored only when it moved, so neither a concurrent start nor a failed
   * write leaves a group without its member behind. Answers the group the generation belongs to afterwards, this one
   * or the one a concurrent start moved it into, or none when it stays alone, is deleted or is unknown.
   */
  readonly start = Effect.fn('SqlGenerationGroups.start')(
    {
      self: this,
    },
    function* (original: GenerationRef, group: GenerationGroup, member: Generation) {
      const groupRow = yield* recordRow(this.userId, group);
      const memberRow = yield* recordRow(this.userId, member);
      const moved = this.sql`EXISTS (SELECT 1 FROM generations WHERE ${generationRowKey(this, original)} AND group_id = ${groupRow.requestId})`;

      yield* this.database.atomically([
        this.sql`UPDATE generations SET group_id = ${groupRow.requestId}, is_listed = 0
          WHERE ${generationRowKey(this, original)} AND kind = 'generation' AND ${liveGenerationRows(this.sql)} AND group_id IS NULL
          AND NOT EXISTS (SELECT 1 FROM generations WHERE ${generationRowKey(this, member)})`,
        this.sql`INSERT INTO generations (user_id, draft_id, request_id, kind, status, is_listed, created, body)
          SELECT ${groupRow.userId}, ${groupRow.draftId}, ${groupRow.requestId}, ${groupRow.kind}, ${groupRow.status}, ${groupRow.isListed}, ${groupRow.created}, ${groupRow.body}
          WHERE ${moved}`,
        this.sql`INSERT INTO generations (user_id, draft_id, request_id, kind, status, is_listed, created, group_id, body)
          SELECT ${memberRow.userId}, ${memberRow.draftId}, ${memberRow.requestId}, ${memberRow.kind}, ${memberRow.status}, ${memberRow.isListed}, ${memberRow.created}, ${groupRow.requestId}, ${memberRow.body}
          WHERE ${moved}`,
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
