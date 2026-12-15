import { type ProcessUnfinished, unfinishedReport } from '@microeinhundert/effect-kit';
import { Match } from 'effect';

/**
 * The command a process failure is worded for: the command line, without quotes, and what to install where it could
 * not start.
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
}

/**
 * The fix of a command that did not run to its end: one that had not ended after its deadline, that a signal ended (the
 * runner out of memory, a cancelled job) or that was lost after it started needs a rerun; one that could not start needs
 * the tool.
 */
const fixOf = (tool: string, reason: ProcessUnfinished['reason']) => {
  return Match.value(reason).pipe(
    Match.tag('ProcessTimedOut', () => {
      return 'Rerun the job; should the command keep hanging, run it by hand to see what it waits for.';
    }),
    Match.tag('ProcessSignalled', () => {
      return 'Rerun the job; should the runner keep ending it, give the job more memory.';
    }),
    Match.tag('ProcessLost', () => {
      return 'Rerun the job; should it keep failing, run the command by hand to see what it does.';
    }),
    Match.tag('ProcessNotStarted', () => {
      return `Install ${tool} on the runner, then rerun the job.`;
    }),
    Match.exhaustive,
  );
};

/**
 * The message and the fix of a command that did not run to its end: the words every tool's unfinished process gets
 * (`unfinishedReport`) naming the command line, and the fix of its reason. Each caller puts them in its own failure.
 */
export const unfinishedWords = ({ line, tool }: UnfinishedCommand) => {
  return (error: Pick<ProcessUnfinished, 'reason'>) => {
    return {
      fix: fixOf(tool, error.reason),
      message: `${unfinishedReport(`\`${line}\``, error.reason).message}.`,
    };
  };
};
