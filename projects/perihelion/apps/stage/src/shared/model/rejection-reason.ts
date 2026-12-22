import { Predicate } from 'effect';

/**
 * What a rejected promise of a library (sharp, Playwright) says: an error's message, or the value as text.
 */
export const rejectionReason = (cause: unknown) => {
  if (Predicate.isError(cause)) {
    return cause.message;
  }

  return globalThis.String(cause);
};
