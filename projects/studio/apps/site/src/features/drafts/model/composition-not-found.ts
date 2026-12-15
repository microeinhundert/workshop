import { NotFoundError } from '#src/shared/model/studio-failures.ts';

/**
 * The failure of addressing a draft the signed-in user does not have.
 */
export const compositionNotFound = () => {
  return NotFoundError.make({
    message: 'Composition not found',
  });
};
