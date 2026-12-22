// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Function, Option, Result, Schema } from 'effect';

import type { GitReadFailed } from '#src/features/git/model/git-failures.ts';
import { RemoteNameSchema } from '#src/features/git/model/remote-name.ts';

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
type SkipState = typeof SkipStateSchema.Type;

/**
 * The options of the work-saved Policy, as a configuration writes them. Each option's meaning and default are on the
 * option itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and the
 * docs site's option tables render.
 */
export const WorkSavedOptionsSchema = Schema.Struct({
  protectedBranches: Schema.String.annotate({
    examples: ['release/*'],
  })
    .pipe(Schema.Array)
    .annotate({
      description: "Globs of the branches that are never judged; the repository's default branch when absent. The deploy branches of the repository's project are never judged either.",
    })
    .pipe(Schema.optionalKey),
  remote: Schema.optionalKey(
    RemoteNameSchema.annotate({
      description: 'The remote a branch that was never pushed is pushed to; `origin` when absent.',
      examples: ['origin'],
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
 * Whether the options require something of a branch; everything where they name nothing.
 */
export const isRequired = (options: WorkSavedOptions, requirement: typeof RequirementSchema.Type) => {
  return Array.contains(options.require ?? RequirementSchema.literals, requirement);
};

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
 * What git says about a touched branch at turn end.
 */
export interface BranchStatus {
  /**
   * The commits its upstream lacks, or, with no upstream, that no remote has; the failure where git gives no count, and
   * 0 where nobody asked for one.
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
 * The work a branch owes under the options; none when it owes nothing. Commits git gives no count of are owed, since
 * they may be unpushed.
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
