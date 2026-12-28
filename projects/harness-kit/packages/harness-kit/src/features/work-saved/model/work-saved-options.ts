// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Effect, Schema } from 'effect';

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
  remote: RemoteNameSchema.annotate({
    description: 'The remote a branch that was never pushed is pushed to.',
    examples: ['origin'],
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed('origin'))),
  require: RequirementSchema.pipe(Schema.Array)
    .annotate({
      description: 'What a touched branch must be: `committed`, `pushed`, or both.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(RequirementSchema.literals))),
  skipStates: SkipStateSchema.pipe(Schema.Array)
    .annotate({
      description: 'The operations in progress that spare a branch: `merge`, `rebase`, `cherry-pick`, `revert`.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(SkipStateSchema.literals))),
});

/**
 * The options of the work-saved Policy.
 */
export type WorkSavedOptions = typeof WorkSavedOptionsSchema.Type;

/**
 * Whether the options require something of a branch.
 */
export const isRequired = (options: WorkSavedOptions, requirement: typeof RequirementSchema.Type) => {
  return Array.contains(options.require, requirement);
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
 * The git dir entries that show one of the given operations in progress.
 */
export const skipMarkers = (states: readonly SkipState[]) => {
  return Array.flatMap(states, (state) => {
    return SKIP_STATE_MARKERS.get(state);
  });
};
