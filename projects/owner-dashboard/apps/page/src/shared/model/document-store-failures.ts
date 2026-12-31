import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { CollectionNameSchema } from '@microeinhundert/owner-dashboard-documents';
import { Schema } from 'effect';

/**
 * Tells the failure from any other of the same fields.
 */
interface ChangeRefusedBrand {
  readonly brand: unique symbol;
}

/**
 * Tells the failure from any other of the same fields.
 */
interface CollectionLostBrand {
  readonly brand: unique symbol;
}

/**
 * A collection that the store gives no longer, or never gave.
 */
export class CollectionLost extends Schema.TaggedError<CollectionLost, CollectionLostBrand>()('CollectionLost', {
  cause: ServerOnlyCause,
  collection: CollectionNameSchema,
}) {}

/**
 * A change that the store did not save.
 */
export class ChangeRefused extends Schema.TaggedError<ChangeRefused, ChangeRefusedBrand>()('ChangeRefused', {
  cause: ServerOnlyCause,
  collection: CollectionNameSchema,
}) {}
