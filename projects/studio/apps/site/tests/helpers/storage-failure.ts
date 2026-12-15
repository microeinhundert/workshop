import { Effect } from 'effect';

import { OperationError } from '#src/shared/model/studio-failures.ts';

/**
 * A save the storage could not complete.
 */
export const storageFailure = Effect.fail(
  OperationError.make({
    message: 'Studio could not complete this operation',
  }),
);
