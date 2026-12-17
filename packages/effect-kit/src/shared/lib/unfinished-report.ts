// @node-only: words the failure of a child process, which only Node can run.

import { Duration, Match, String } from 'effect';

import type { ProcessUnfinished } from '#src/shared/lib/process-failures.ts';

/**
 * A process that did not run to an exit code, in plain words: what happened to the named tool, and what it printed
 * where a signal stopped it (empty otherwise).
 */
export interface UnfinishedReport {
  readonly message: string;
  readonly output: string;
}

/**
 * The words of a process that did not run to an exit code, which a caller puts into its own failure: the tool could not
 * start, was lost after it started, was stopped by a signal (with what it printed, standard output first) or had not
 * finished at its deadline.
 */
export const unfinishedReport = (tool: string, reason: ProcessUnfinished['reason']): UnfinishedReport => {
  return Match.value(reason).pipe(
    Match.tag('ProcessNotStarted', ({ message }) => {
      return {
        message: `Could not run ${tool}: ${message}`,
        output: '',
      };
    }),
    Match.tag('ProcessLost', ({ message }) => {
      return {
        message: `${tool} was lost before it finished: ${message}`,
        output: '',
      };
    }),
    Match.tag('ProcessSignalled', ({ signal, stderr, stdout }) => {
      return {
        message: `${tool} was stopped by ${signal} before it finished`,
        output: String.concat(stdout, stderr),
      };
    }),
    Match.tag('ProcessTimedOut', ({ after }) => {
      return {
        message: `${tool} had not finished after ${Duration.format(after)} and was stopped`,
        output: '',
      };
    }),
    Match.exhaustive,
  );
};
