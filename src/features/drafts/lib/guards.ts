import { type Option, Result } from 'effect';

import type { Composition } from '@/features/drafts/model/composition';
import { NotFoundError } from '@/shared/model/errors';

/**
 * Turns a repository lookup into a Result that fails with NotFoundError when the draft
 * does not exist, so callers can treat a missing draft as a typed failure.
 */
export const requireComposition = (value: Option.Option<Composition>): Result.Result<Composition, NotFoundError> => {
  return Result.fromOption(value, () => {
    return NotFoundError.make({ message: 'Composition not found' });
  });
};
