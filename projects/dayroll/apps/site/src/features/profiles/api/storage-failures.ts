import { Schema } from 'effect';

/**
 * A D1 failure carries no SQL or user data into the response.
 */
export class StorageFailure extends Schema.TaggedError<
  StorageFailure,
  {
    readonly brand: unique symbol;
  }
>()('StorageFailure', {}) {}
