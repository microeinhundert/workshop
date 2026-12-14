import { Array, Effect } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';

import type { ImageNameRegistry } from '#src/features/drafts/model/image-names.ts';
import { liveGenerationRows } from '#src/shared/api/database/live-generation-rows.ts';
import type { UserDatabase } from '#src/shared/api/database/user-database.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import type { DraftId, ImageId, UserId } from '#src/shared/model/identifiers.ts';

/**
 * Answers from the `drafts` and `generations` tables whether an upload is still named, in one statement: a draft body
 * or a generation body that was not deleted mentions the image id, or the given draft names a request that has no
 * generation row yet (it claimed the draft, and its record, which keeps its references, is about to be written). An id
 * is random and appears in a body only as an image id, so a mention is a naming; a body that mentions it in any other
 * way would only make the answer lean towards keeping the upload.
 */
export class SqlImageNames implements ImageNameRegistry {
  readonly sql: SqlClient;

  readonly userId: UserId;

  /**
   * Whether a draft, a live generation or a claim without a record names the upload.
   */
  readonly isNamed = Effect.fn('SqlImageNames.isNamed')(
    {
      self: this,
    },
    function* (draftId: DraftId, imageId: ImageId) {
      const rows = yield* this.sql`SELECT 1 FROM (SELECT 1)
        WHERE EXISTS (SELECT 1 FROM drafts WHERE user_id = ${this.userId} AND instr(body, ${imageId}) > 0)
        OR EXISTS (SELECT 1 FROM generations WHERE user_id = ${this.userId} AND ${liveGenerationRows(this.sql)} AND instr(body, ${imageId}) > 0)
        OR EXISTS (SELECT 1 FROM drafts AS draft WHERE draft.user_id = ${this.userId} AND draft.id = ${draftId}
          AND json_extract(draft.body, '$.lastJob') IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM generations AS claimed WHERE claimed.user_id = draft.user_id AND claimed.draft_id = draft.id
            AND claimed.request_id = json_extract(draft.body, '$.lastJob')))`;

      return Array.isReadonlyArrayNonEmpty(rows);
    },
    Effect.mapError(failure),
  );

  /**
   * Answers for the uploads of the given user's database.
   */
  constructor({ database, userId }: UserDatabase) {
    this.sql = database.sql;
    this.userId = userId;
  }
}
