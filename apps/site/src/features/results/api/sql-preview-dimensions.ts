import { Effect, Schema, Struct } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import { findOneOption } from 'effect/sql/SqlSchema';

import type { UserDatabase } from '#src/shared/api/database/user-database.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import { type GenerationRef, GenerationRefSchema, type UserId } from '#src/shared/model/identifiers.ts';
import { type Dimensions, DimensionsSchema } from '#src/shared/model/images.ts';

/**
 * The preview version of one generation whose dimensions a query reads.
 */
const PreviewVersionSchema = GenerationRefSchema.mapFields(
  Struct.assign({
    version: Schema.String,
  }),
);

/**
 * The cached pixel dimensions of a generation's original, one row per preview version, in the
 * `preview_dimensions` table, scoped to one user.
 */
export class SqlPreviewDimensions {
  /**
   * Reads the dimensions cached for one preview version, or none.
   */
  readonly find = findOneOption({
    execute: (key: typeof PreviewVersionSchema.Encoded) => {
      return this.sql`SELECT width, height FROM preview_dimensions WHERE user_id = ${this.userId} AND draft_id = ${key.draftId} AND request_id = ${key.requestId} AND version = ${key.version}`;
    },
    Request: PreviewVersionSchema,
    Result: DimensionsSchema,
  });

  readonly sql: SqlClient;

  readonly userId: UserId;

  /**
   * Caches the dimensions for one preview version, replacing what was cached.
   */
  readonly save = Effect.fn('SqlPreviewDimensions.save')(
    {
      self: this,
    },
    function* (ref: GenerationRef, version: string, dimensions: Dimensions) {
      yield* this.sql`INSERT INTO preview_dimensions ${this.sql.insert({
        ...ref,
        ...dimensions,
        userId: this.userId,
        version,
      })} ON CONFLICT (user_id, draft_id, request_id, version) DO UPDATE SET width = excluded.width, height = excluded.height`;
    },
    Effect.mapError(failure),
  );

  /**
   * Stores the preview dimensions of the given user's database.
   */
  constructor({ database, userId }: UserDatabase) {
    this.sql = database.sql;
    this.userId = userId;
  }

  /**
   * Reads the dimensions cached for one preview version, or none.
   */
  get(ref: GenerationRef, version: string) {
    return this.find({
      ...ref,
      version,
    }).pipe(Effect.mapError(failure));
  }

  /**
   * Forgets every preview version of a generation.
   */
  remove(ref: GenerationRef) {
    return this.sql`DELETE FROM preview_dimensions WHERE user_id = ${this.userId} AND draft_id = ${ref.draftId} AND request_id = ${ref.requestId}`.pipe(Effect.asVoid, Effect.mapError(failure));
  }
}
