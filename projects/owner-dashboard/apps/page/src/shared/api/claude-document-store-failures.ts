import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * Tells the failure from any other of the same fields.
 */
interface DatabaseRefusedBrand {
  readonly brand: unique symbol;
}

/**
 * The frame of the page gave it no database.
 */
export class DatabaseRefused extends Schema.TaggedError<DatabaseRefused, DatabaseRefusedBrand>()('DatabaseRefused', {
  cause: Schema.optionalKey(ServerOnlyCause),
}) {}
