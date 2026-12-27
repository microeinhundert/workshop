import { type ProcessUnfinished, unfinishedReport } from '@microeinhundert/effect-kit';
import { Function, Match } from 'effect';

import type { RunPlace } from '#src/shared/api/run-place.ts';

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
   * Where release-kit runs, which says what is run again; a job where it is left out.
   */
  readonly place?: RunPlace;
  /**
   * The fix in a job where the command was stopped at its limit; a rerun where it is left out.
   */
  readonly timedOut?: string;
  /**
   * What the machine lacks where the command could not start.
   */
  readonly tool: string;
}

/**
 * The fix of a command that hangs in a job, where its caller gives no other.
 */
const HANGING_FIX = 'Rerun the job; should the command keep hanging, run it by hand to see what it waits for.';

/**
 * The fix of a command that did not run to its end on a person's machine, by the reasons of {@link jobFix}.
 */
const machineFix = (tool: string, reason: ProcessUnfinished['reason']) => {
  return Match.value(reason).pipe(
    Match.tag('ProcessTimedOut', Function.constant('Run it by hand to see what it waits for, then run release-kit again.')),
    Match.tag('ProcessSignalled', Function.constant('Run release-kit again; should the machine keep ending it, free some of its memory first.')),
    Match.tag('ProcessLost', Function.constant('Run release-kit again; should it keep failing, run the command by hand to see what it does.')),
    Match.tag('ProcessNotStarted', () => {
      return `Install ${tool} on this machine, then run release-kit again.`;
    }),
    Match.exhaustive,
  );
};

/**
 * The fix of a command that did not run to its end in a job: one that had not ended after its deadline, that a signal
 * ended (the runner out of memory, a cancelled job) or that was lost after it started needs a rerun; one that could not
 * start needs the tool.
 */
const jobFix = ({ timedOut = HANGING_FIX, tool }: UnfinishedCommand, reason: ProcessUnfinished['reason']) => {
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
 * The fix of a command that did not run to its end, for where release-kit runs.
 */
const fixOf = (command: UnfinishedCommand, reason: ProcessUnfinished['reason']) => {
  if (command.place !== 'machine') {
    return jobFix(command, reason);
  }

  return machineFix(command.tool, reason);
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
