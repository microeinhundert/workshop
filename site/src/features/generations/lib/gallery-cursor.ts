import { Option, Result, String } from 'effect';

import { ValidationError } from '@/shared/model/domain-errors';

/**
 * Longest gallery cursor accepted, rejecting oversized values before they reach storage listing.
 */
const MAX_GALLERY_CURSOR_LENGTH = 4096;

/**
 * Fails when a gallery cursor is present but longer than any cursor storage issues.
 */
export const requireGalleryCursor = (cursor: string | undefined): Result.Result<void, ValidationError> => {
  const isOversized = Option.exists(Option.fromUndefinedOr(cursor), (value) => {
    return String.length(value) > MAX_GALLERY_CURSOR_LENGTH;
  });

  if (isOversized) {
    return Result.fail(ValidationError.make({ message: 'Invalid generations cursor' }));
  }

  return Result.void;
};
