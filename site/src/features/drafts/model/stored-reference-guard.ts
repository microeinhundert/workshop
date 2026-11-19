import { type Option, Result } from 'effect';

import { MissingReferenceError } from '@/shared/model/domain-errors';

/**
 * Fails with MissingReferenceError when a reference's stored image has vanished, so the
 * user attaches it again instead of generating with a gap.
 */
export const requireStoredReference = <Asset>(asset: Option.Option<Asset>): Result.Result<Asset, MissingReferenceError> => {
  return Result.fromOption(asset, () => {
    return MissingReferenceError.make({ message: 'A saved reference image is unavailable; attach it again before generating' });
  });
};
