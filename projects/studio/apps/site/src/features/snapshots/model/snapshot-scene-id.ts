import { type SnapshotId, SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Result, Schema } from 'effect';

import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Decodes the text of a snapshot id, failing for text that is none.
 */
const decodeSnapshotId = Schema.decodeUnknownResult(SnapshotIdSchema);

/**
 * The snapshot id a request wrote, or the validation failure that names it and shows the form an id has.
 */
export const requireSnapshotId = (text: string): Result.Result<SnapshotId, ValidationError> => {
  return Result.mapError(decodeSnapshotId(text), () => {
    return ValidationError.make({
      message: `"${text}" is not a snapshot ID. Use the ID the snapshot search returned, such as commons:128734512, openverse:<uuid> or flickr:53012345678.`,
    });
  });
};
