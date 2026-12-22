import { Array } from 'effect';

import type { Objection } from '#src/features/session/lib/stop-check.ts';
import { boundOutput, type OutputBounds } from '#src/features/stop-command/model/output-bound.ts';
import { shownName } from '#src/shared/model/printed-text.ts';

/**
 * What a stop command's objection is about.
 */
export interface CheckRun {
  /**
   * The command as it ran.
   */
  readonly command: string;
  /**
   * The path of the log file that holds its full output.
   */
  readonly log: string;
  /**
   * The name of the log file in the session state.
   */
  readonly logName: string;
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
 * The objection to a command that failed: its output, shortened by the bounds, and where the full output is.
 */
export const failedObjection = (run: CheckRun, outcome: CommandOutcome, bounds: OutputBounds): Objection => {
  const { exitCode } = outcome;
  const bounded = boundOutput(outcome.output, bounds);
  const report = Array.join(bounded.lines, '\n');
  const where = bounded.shortened ? `The output above is shortened. The full output is in ${shownName(run.log)}.` : `The full output is in ${shownName(run.log)}.`;

  return {
    fix: `Fix these issues, then end the turn again; \`${run.command}\` in ${shownName(run.root)} checks them.`,
    reason: `\`${run.command}\` failed (exit ${exitCode}). Fix these issues:\n\n${report}\n\n${where}`,
    state: Array.join(['failed', run.root, run.command, `${exitCode}`, report], '\n'),
  };
};
