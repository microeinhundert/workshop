import type { CliError } from 'effect/cli';

/**
 * A failure, how the command line prints it and the row's title.
 */
export interface PrintedFailure {
  readonly failure: {
    readonly [CliError.userMessage]: string;
  };
  readonly printed: string;
  readonly title: string;
}

/**
 * What is wrong and the step that clears it, the fields of every failure with a fix line.
 */
export const FIXABLE = {
  fix: 'Do the fix.',
  message: 'Something failed.',
};

/**
 * {@link FIXABLE} as the command line prints it: the message, then the fix on a line of its own.
 */
export const FIXABLE_PRINTED = 'Something failed.\nFix: Do the fix.';
