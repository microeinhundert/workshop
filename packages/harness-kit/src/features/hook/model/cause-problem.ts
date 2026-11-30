import { Formatter, Predicate } from 'effect';

/**
 * What went wrong, in a few words for a message, from the error or defect that caused it: the name and message of an
 * `Error`, or the formatted value of anything else.
 */
export const causeProblem = (cause: unknown) => {
  if (Predicate.isError(cause)) {
    return `${cause.name}: ${cause.message}`;
  }

  return Formatter.format(cause);
};
