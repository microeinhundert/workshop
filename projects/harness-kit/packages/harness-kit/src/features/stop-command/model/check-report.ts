import { Array, type Duration } from 'effect';

import type { OutputLog } from '#src/features/scoped-check/lib/output-log.ts';
import { unfinishedText } from '#src/features/scoped-check/model/check-timeout.ts';
import { fullOutputText, limitOutput, type OutputLimits, showAll } from '#src/features/scoped-check/model/output-limit.ts';
import type { Objection } from '#src/features/session/lib/stop-check.ts';
import { shownName } from '#src/shared/model/printed-text.ts';

/**
 * What a stop command's objection is about, with the log that holds its full output.
 */
export interface CheckRun extends OutputLog {
  /**
   * The command as it ran.
   */
  readonly command: string;
  /**
   * The folder it ran in.
   */
  readonly root: string;
}

/**
 * How a stop command ended: its exit code and everything it wrote, standard error in line with standard output.
 */
export interface CommandOutcome {
  readonly exitCode: number;
  readonly output: string;
}

/**
 * A file a stop command needs, relative to the folder it runs in.
 */
interface RequiredFile {
  readonly file: string;
  /**
   * The command that installs it.
   */
  readonly hint: string;
}

/**
 * The objection to a changed workspace whose required file is missing: the command cannot run until `hint` installs it.
 */
export const missingFileObjection = (run: CheckRun, required: RequiredFile): Objection => {
  const { file, hint } = required;

  return {
    fix: `Run \`${hint}\` in ${shownName(run.root)}, then end the turn again.`,
    reason: `Files the stop check \`${run.command}\` covers changed, but ${shownName(run.root)} has no \`${file}\`, so it cannot run.`,
    state: Array.join(['missing', run.root, file], '\n'),
  };
};

/**
 * The objection to a command that was interrupted on its retry too, so it measured nothing.
 */
export const interruptedObjection = (run: CheckRun, exitCode: number): Objection => {
  return {
    fix: `Run \`${run.command}\` by hand in ${shownName(run.root)} and fix what it reports; its last output is in ${shownName(run.log)}.`,
    reason: `The stop check \`${run.command}\` was interrupted twice (exit ${exitCode}), so nothing was measured.`,
    state: Array.join(['interrupted', run.root, run.command, `${exitCode}`], '\n'),
  };
};

/**
 * What is said of a command that had the given time and did not end in it.
 */
export const unfinishedReason = (run: CheckRun, had: Duration.Duration) => {
  return `The stop check \`${run.command}\` ${unfinishedText(had)}, so nothing was measured.`;
};

/**
 * The objection to a command that did not end in the time it had.
 */
export const unfinishedObjection = (run: CheckRun, had: Duration.Duration): Objection => {
  return {
    fix: `Run \`${run.command}\` by hand in ${shownName(run.root)} and fix what it reports, then end the turn again.`,
    reason: unfinishedReason(run, had),
    state: Array.join(['unfinished', run.root, run.command], '\n'),
  };
};

/**
 * The objection to a command that failed: its output, shortened to the limits, and where the full output is.
 */
export const failedObjection = (run: CheckRun, outcome: CommandOutcome, limits: OutputLimits): Objection => {
  const { exitCode } = outcome;
  const limited = limitOutput(outcome.output, showAll, limits);
  const report = Array.join(limited.lines, '\n');

  return {
    fix: `Fix these issues, then end the turn again; \`${run.command}\` in ${shownName(run.root)} checks them.`,
    reason: `\`${run.command}\` failed (exit ${exitCode}). Fix these issues:\n\n${report}\n\n${fullOutputText(limited.shortened, run.log)}`,
    state: Array.join(['failed', run.root, run.command, `${exitCode}`, report], '\n'),
  };
};
