import { type Option, Result, Schema } from 'effect';

import { MAX_COLLECTION_NAME_LENGTH, MAX_COLLECTIONS, SnapshotCollectionNameSchema } from '#src/features/snapshots/model/snapshot-collections.ts';
import { NotFoundError, ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Reads the name a person typed for a collection, as it would be kept.
 */
const decodeName = Schema.decodeUnknownResult(SnapshotCollectionNameSchema);

/**
 * The collection name a person typed: the text without the space around it, failing with a validation failure that
 * says what a name is when it is empty or too long.
 */
export const requireCollectionName = (text: string): Result.Result<string, ValidationError> => {
  return Result.mapError(decodeName(text), () => {
    return ValidationError.make({
      message: `Name the collection in 1 to ${MAX_COLLECTION_NAME_LENGTH} characters`,
    });
  });
};

/**
 * The failure of naming a collection that is none.
 */
const notCollection = () => {
  return NotFoundError.make({
    message: 'That collection does not exist',
  });
};

/**
 * The failure of making a collection once the person keeps the most there may be.
 */
const noRoom = () => {
  return ValidationError.make({
    message: `You can keep at most ${MAX_COLLECTIONS} collections`,
  });
};

/**
 * The collection a creation answered, failing with a validation failure when the person keeps the most there may be.
 */
export const requireRoomForCollection = <Value>(created: Option.Option<Value>): Result.Result<Value, ValidationError> => {
  return Result.fromOption(created, noRoom);
};

/**
 * The value a collection's read answered, failing not found when the collection is none.
 */
export const requireSnapshotCollection = <Value>(found: Option.Option<Value>): Result.Result<Value, NotFoundError> => {
  return Result.fromOption(found, notCollection);
};
