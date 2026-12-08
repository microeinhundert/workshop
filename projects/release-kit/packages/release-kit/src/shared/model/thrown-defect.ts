import { Array, Predicate } from 'effect';

/**
 * The names of the errors JavaScript throws for a mistake in the code rather than in what it was given: a call of what
 * is no function, a name that is not defined, a value out of its range.
 */
const DEFECT_ERRORS = ['RangeError', 'ReferenceError', 'TypeError'];

/**
 * Whether a value another package threw is a bug in its code (or in how release-kit calls it) rather than a problem
 * with the repository it read: such a throw is a defect, reported with its stack, never a failure with a fix.
 */
export const isThrownDefect = (cause: unknown) => {
  return Predicate.isError(cause) && Array.contains(DEFECT_ERRORS, cause.name);
};
