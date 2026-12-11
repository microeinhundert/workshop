import type { Violation } from '#src/features/check/model/check.ts';

/**
 * A count with its noun, in the singular for one.
 */
export const counted = (count: number, singular: string, plural = `${singular}s`) => {
  return `${count} ${count === 1 ? singular : plural}`;
};

/**
 * A Violation as the command line prints it: the entry's id and the message, then the `Fix:` line, which carries the
 * entry's `hint` and `ruleDoc` where it has them.
 */
export const violationText = (violation: Violation) => {
  return `${violation.entry}: ${violation.message}\nFix: ${violation.fix}`;
};
