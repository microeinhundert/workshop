import { Function, Option, Result } from 'effect';

import type { GitReadFailed } from '#src/features/git/model/git-failures.ts';
import { isRequired, type WorkSavedOptions } from '#src/features/work-saved/model/work-saved-options.ts';

/**
 * What git says about a touched branch at turn end.
 */
export interface BranchStatus {
  /**
   * The commits its upstream lacks, or, with no upstream, that no remote has;
   * the failure where git gives no count, and 0 where nobody asked for one.
   */
  readonly ahead: Result.Result<number, GitReadFailed>;
  /**
   * The branch.
   */
  readonly branch: string;
  /**
   * The changed and untracked files, as `git status --porcelain` lists them (none when not checked out).
   */
  readonly changed: readonly string[];
  /**
   * Whether the working copy has it checked out, so that its changes are the branch's.
   */
  readonly checkedOut: boolean;
  /**
   * The commit the branch points at.
   */
  readonly head: string;
  /**
   * The working copy.
   */
  readonly root: string;
  /**
   * Whether it has an upstream branch.
   */
  readonly upstream: boolean;
}

/**
 * The work a branch holds that is only on this machine: its changed files and unpushed commits, each counted only when
 * the options require it, and the failure where git gives no count of the commits, which may then be unpushed.
 */
export interface OwedWork {
  readonly status: BranchStatus;
  readonly uncommitted: number;
  readonly uncounted: Option.Option<GitReadFailed>;
  readonly unpushed: number;
}

/**
 * The work a branch owes under the options; none when it owes nothing.
 * Commits git gives no count of are owed, since they may be unpushed.
 */
export const owedWork = (status: BranchStatus, options: WorkSavedOptions): Option.Option<OwedWork> => {
  const owed: OwedWork = {
    status,
    uncommitted: isRequired(options, 'committed') ? status.changed.length : 0,
    uncounted: Result.getFailure(status.ahead),
    unpushed: Result.getOrElse(status.ahead, Function.constant(0)),
  };

  return Option.liftPredicate(owed, () => {
    return owed.uncommitted + owed.unpushed > 0 || Option.isSome(owed.uncounted);
  });
};
