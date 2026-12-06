/**
 * A failure as the command line prints it: what is wrong, then the step that clears it.
 */
export interface FixableFailure {
  readonly fix: string;
  readonly message: string;
}

/**
 * The text of a failure the command line prints or a hook answers with: its message, then `Fix: ` and its fix on a line
 * of its own.
 */
export const withFixLine = (failure: FixableFailure) => {
  return `${failure.message}\nFix: ${failure.fix}`;
};
