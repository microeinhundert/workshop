import { Result } from 'effect';

import { GenerationNotReadyError } from '@/shared/model/domain-errors';

/**
 * Fails with the given message unless the generation has finished, guarding operations that need a stored
 * result such as follow-up edits and previews.
 */
export const requireGenerationReady = (ready: boolean, message: string): Result.Result<void, GenerationNotReadyError> => {
  if (!ready) {
    return Result.fail(GenerationNotReadyError.make({ message }));
  }

  return Result.void;
};
