import { NotFoundError } from '#src/shared/model/studio-failures.ts';

/**
 * The failure of an operation that addresses a generation that was deleted, or one that has nothing saved to build on
 * because it was.
 */
export const generationDeleted = () => {
  return NotFoundError.make({
    message: 'Generation deleted',
  });
};
