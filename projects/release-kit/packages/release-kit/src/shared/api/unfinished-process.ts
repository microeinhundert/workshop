import { type ProcessUnfinished, unfinishedReport } from '@microeinhundert/effect-kit';
import { Function, Match } from 'effect';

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
   * The fix where the command was stopped at its limit; a rerun where it is left out.
   */
  readonly timedOut?: string;
  /**
   * What the runner lacks where the command could not start.
   */
  readonly tool: string;
}

/**
 * The fix of a command that hangs, where its caller gives no other.
 */
const HANGING_FIX = 'Rerun the job; should the command keep hanging, run it by hand to see what it waits for.';

/**
 * The fix of a command that did not run to its end: one that had not ended after its deadline, that a signal ended (the
 * runner out of memory, a cancelled job) or that was lost after it started needs a rerun; one that could not start
 * needs the tool.
 */
const fixOf = ({ timedOut = HANGING_FIX, tool }: UnfinishedCommand, reason: ProcessUnfinished['reason']) => {
  return Match.value(reason).pipe(
    Match.tag('ProcessTimedOut', Function.constant(timedOut)),
    Match.tag('ProcessSignalled', Function.constant('Rerun the job; should the runner keep ending it, give the job more memory.')),
    Match.tag('ProcessLost', Function.constant('Rerun the job; should it keep failing, run the command by hand to see what it does.')),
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
export const unfinishedWords = (command: UnfinishedCommand) => {
  return (error: Pick<ProcessUnfinished, 'reason'>) => {
    return {
      fix: fixOf(command, error.reason),
      message: `${unfinishedReport(`\`${command.line}\``, error.reason).message}.`,
    };
  };
};
