import type { ProcessUnfinished } from '@microeinhundert/effect-kit';
import { Match } from 'effect';

/**
 * The command a process failure is worded for: the command line, how long it was given in the words the message says it
 * in, and what to install where it could not start.
 */
interface UnfinishedCommand {
  /**
   * The command line, without quotes.
   */
  readonly line: string;
  /**
   * What the runner lacks where the command could not start.
   */
  readonly tool: string;
  /**
   * The deadline in the words of the message (`30 seconds`, `5 minutes`).
   */
  readonly within: string;
}

/**
 * A message with its fix.
 */
const words = (fix: string, message: string) => {
  return {
    fix,
    message,
  };
};

/**
 * The message and the fix of a command that did not run to its end: one that had not ended after its deadline or that a
 * signal ended (the runner out of memory, a cancelled job) needs a rerun; one that was lost after it started needs a
 * rerun too; one that could not start needs the tool. Each caller puts them in its own failure.
 */
export const unfinishedWords = ({ line, tool, within }: UnfinishedCommand) => {
  return (error: Pick<ProcessUnfinished, 'reason'>) => {
    return Match.value(error.reason).pipe(
      Match.tag('ProcessTimedOut', () => {
        return words('Rerun the job; should the command keep hanging, run it by hand to see what it waits for.', `\`${line}\` had not ended after ${within}, so release-kit stopped it.`);
      }),
      Match.tag('ProcessSignalled', ({ signal }) => {
        return words('Rerun the job; should the runner keep ending it, give the job more memory.', `\`${line}\` was ended by ${signal}.`);
      }),
      Match.tag('ProcessLost', ({ message }) => {
        return words('Rerun the job; should it keep failing, run the command by hand to see what it does.', `\`${line}\` was lost after it started: ${message}.`);
      }),
      Match.tag('ProcessNotStarted', ({ message }) => {
        return words(`Install ${tool} on the runner, then rerun the job.`, `\`${line}\` could not run: ${message}.`);
      }),
      Match.exhaustive,
    );
  };
};
