import { thrownText } from '@microeinhundert/effect-kit';
import { Predicate } from 'effect';

/**
 * What a rejected promise of a library (sharp) says: an error's message, or the value as text (`thrownText`).
 */
export const rejectionReason = (cause: unknown) => {
  if (Predicate.isError(cause)) {
    return cause.message;
  }

  return thrownText(cause);
};
