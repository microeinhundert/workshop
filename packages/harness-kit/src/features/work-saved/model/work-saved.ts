import { LookupTable } from '@studio/effect-kit';
import { Array, Option, Schema } from 'effect';

/**
 * What a branch must be at turn end: `committed` (no changed or untracked file in its working copy) and `pushed` (no
 * commit its upstream, or any remote, lacks).
 */
const RequirementSchema = Schema.Literals(['committed', 'pushed']);

/**
 * A git operation in progress that leaves a working copy changed on purpose.
 */
const SkipStateSchema = Schema.Literals(['cherry-pick', 'merge', 'rebase', 'revert']);

/**
 * A git operation that, while in progress, spares its branch.
 */
export type SkipState = typeof SkipStateSchema.Type;

/**
 * The options of the work-saved Policy, as a configuration writes them:
 *
 * - `protectedBranches`: globs of the branches that are never judged (default the repository's default branch, the one
 *   `<remote>/HEAD` names, else `main`); the deploy branches of the repository's project (`deploy_branches`) are never
 *   judged either.
 * - `require`: what a touched branch must be (default both `committed` and `pushed`).
 * - `skipStates`: the operations in progress that spare a branch (default all four).
 * - `remote`: the remote a branch that was never pushed is pushed to (default `origin`).
 */
export const WorkSavedOptionsSchema = Schema.Struct({
  protectedBranches: Schema.String.pipe(Schema.Array)
    .annotate({
      description: "Globs of the branches that are never judged; the repository's default branch when absent. The deploy branches of the repository's project are never judged either.",
    })
    .pipe(Schema.optionalKey),
  remote: Schema.optionalKey(
    Schema.String.annotate({
      description: 'The remote a branch that was never pushed is pushed to; `origin` when absent.',
    }),
  ),
  require: RequirementSchema.pipe(Schema.Array)
    .annotate({
      description: 'What a touched branch must be: `committed`, `pushed`, or both (the default).',
    })
    .pipe(Schema.optionalKey),
  skipStates: SkipStateSchema.pipe(Schema.Array)
    .annotate({
      description: 'The operations in progress that spare a branch: `merge`, `rebase`, `cherry-pick`, `revert` (all four when absent).',
    })
    .pipe(Schema.optionalKey),
});

/**
 * The options of the work-saved Policy.
 */
export type WorkSavedOptions = typeof WorkSavedOptionsSchema.Type;

/**
 * The entries of a git dir that show each operation in progress.
 */
const SKIP_STATE_MARKERS = LookupTable.make<SkipState, readonly string[]>({
  'cherry-pick': ['CHERRY_PICK_HEAD'],
  merge: ['MERGE_HEAD'],
  rebase: ['rebase-merge', 'rebase-apply'],
  revert: ['REVERT_HEAD'],
});

/**
 * The git dir entries that show one of the given operations in progress; every operation when the options name none.
 */
export const skipMarkers = (options: WorkSavedOptions) => {
  return Array.flatMap(options.skipStates ?? SkipStateSchema.literals, (state) => {
    return SKIP_STATE_MARKERS.get(state);
  });
};

/**
 * What git says about a touched branch at turn end:
 *
 * - `root`, `branch`, `head`: the working copy, the branch and the commit it points at.
 * - `checkedOut`: whether the working copy has it checked out, so that its changes are the branch's.
 * - `changed`: the changed and untracked files, as `git status --porcelain` lists them (none when not checked out).
 * - `ahead`: the commits its upstream lacks, or, with no upstream, that no remote has.
 * - `upstream`: whether it has an upstream branch.
 */
export interface BranchStatus {
  readonly ahead: number;
  readonly branch: string;
  readonly changed: readonly string[];
  readonly checkedOut: boolean;
  readonly head: string;
  readonly root: string;
  readonly upstream: boolean;
}

/**
 * The work a branch holds that is only on this machine: its changed files and unpushed commits, each counted only when
 * the options require it.
 */
export interface OwedWork {
  readonly status: BranchStatus;
  readonly uncommitted: number;
  readonly unpushed: number;
}

/**
 * The work a branch owes under the options; none when it owes nothing.
 */
export const owedWork = (status: BranchStatus, options: WorkSavedOptions): Option.Option<OwedWork> => {
  const required = options.require ?? RequirementSchema.literals;

  const owed: OwedWork = {
    status,
    uncommitted: Array.contains(required, 'committed') ? status.changed.length : 0,
    unpushed: Array.contains(required, 'pushed') ? status.ahead : 0,
  };

  return Option.liftPredicate(owed, () => {
    return owed.uncommitted > 0 || owed.unpushed > 0;
  });
};
