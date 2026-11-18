import { Result } from 'effect';

import type { Composition } from '@/features/drafts/model/composition';
import { NotFoundError } from '@/shared/model/errors';

export const requireComposition = (value: Composition | null): Result.Result<Composition, NotFoundError> => {
  if (value === null) {
    return Result.fail(new NotFoundError('Composition not found'));
  }
  return Result.succeed(value);
};
