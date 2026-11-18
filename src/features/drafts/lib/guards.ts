import { Result } from 'effect';

import type { Composition } from '@/features/drafts/model/composition';
import { NotFoundError } from '@/shared/model/errors';

/**
 * Turns a repository lookup into a Result that fails with NotFoundError when the draft
 * does not exist, so callers can treat a missing draft as a typed failure.
 */
export const requireComposition = (value: Composition | null): Result.Result<Composition, NotFoundError> => {
  if (value === null) {
    return Result.fail(new NotFoundError('Composition not found'));
  }

  return Result.succeed(value);
};
