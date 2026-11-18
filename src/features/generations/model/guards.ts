import { Result } from 'effect';

import { GenerationNotReadyError } from '@/shared/model/domain-errors';

export const requireGenerationReady = (ready: boolean, message: string): Result.Result<void, GenerationNotReadyError> => {
  if (!ready) {
    return Result.fail(new GenerationNotReadyError(message));
  }
  return Result.void;
};
