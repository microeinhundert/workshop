import { Array, Context, Schema } from 'effect';

import type { Operation } from '#src/shared/model/operation.ts';

/**
 * One schema migration: its number, which orders it, and its name.
 */
export const MigrationSchema = Schema.Struct({
  id: Schema.Int,
  name: Schema.String,
});

/**
 * One schema migration: its number and its name.
 */
export type Migration = typeof MigrationSchema.Type;

/**
 * The database schema as the code sees it: the migrations already applied and those still pending, each in order.
 */
export const MigrationStatusSchema = Schema.Struct({
  applied: Schema.Array(MigrationSchema),
  pending: Schema.Array(MigrationSchema),
});

/**
 * The applied and pending migrations of the database schema.
 */
export type MigrationStatus = typeof MigrationStatusSchema.Type;

/**
 * Whether the database schema matches the code: no migration is pending.
 */
export const isSchemaCurrent = (status: MigrationStatus) => {
  return Array.isReadonlyArrayEmpty(status.pending);
};

/**
 * Port that reads and advances the database schema.
 */
export interface SchemaMigrator {
  /**
   * Applies every pending migration, each atomically with its ledger entry, and answers the resulting status.
   */
  readonly migrate: Operation<MigrationStatus>;
  /**
   * Compares the applied migrations with the code's.
   */
  readonly status: Operation<MigrationStatus>;
}

/**
 * The schema migrator of the request's database. Request-scoped: each request provides the one bound to its own
 * database binding.
 *
 * @effect-leakable-service
 */
export class SchemaMigrations extends Context.Service<SchemaMigrations, SchemaMigrator>()('@microeinhundert/studio-site/shared/model/schema-migrations/SchemaMigrations') {}
