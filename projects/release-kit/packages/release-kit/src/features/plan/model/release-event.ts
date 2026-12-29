import { Function, Option, Schema } from 'effect';

import { type VersionReference, VersionReferenceSchema } from '#src/features/approval/model/version-reference.ts';

/**
 * A manual run's deployment of a published release to a lane, from its `target`, `version` and `lane` inputs: the
 * version of the target as a `<package>@<version>` reference, and the lane. It is a promotion along the lane's `after`
 * chain, a rollback, or the sign-off of a promotion awaiting it.
 */
const LaneDeployInputSchema = Schema.Struct({
  lane: Schema.NonEmptyString,
  version: VersionReferenceSchema,
});

/**
 * What started a run, the planner's third input:
 *
 * - `push` to a branch, which releases the Project's versioned targets into its `release` lanes when the branch is the
 *   default one, and starts the `push` lanes naming the branch;
 * - `dispatch`, a manual run on a branch, which releases as a push to it does and starts the `dispatch` lanes. Its
 *   `reject` input, a `<package>@<version>` reference, records the rejection of a version a maintainer rejected on
 *   npmjs.com, or of a `files` target's version given up before it was released, which the deploy job of the version's
 *   target and lane records before it plans, and which every job's plan already treats as rejected where the version is
 *   not released (the registry lacks it), so that no job stages or publishes it again; its `deploy`
 *   ({@link LaneDeployInputSchema}) deploys a release to the lane it names, and releases nothing else; its `dryRun`
 *   plans, verifies and builds, and runs each kind's dry check, writing nothing;
 * - `pull_request`, a pull request opened, pushed to or reopened, by
 *   its number and head branch, which starts the `pull_request` lanes.
 */
export const ReleaseEventSchema = Schema.TaggedUnion({
  dispatch: {
    branch: Schema.NonEmptyString,
    deploy: LaneDeployInputSchema.pipe(Schema.optionalKey),
    dryRun: Schema.Literal(true).pipe(Schema.optionalKey),
    reject: VersionReferenceSchema.pipe(Schema.optionalKey),
  },
  pull_request: {
    branch: Schema.NonEmptyString,
    number: Schema.Int,
  },
  push: {
    branch: Schema.NonEmptyString,
  },
});

/**
 * A release event.
 */
export type ReleaseEvent = typeof ReleaseEventSchema.Type;

/**
 * The version a manual run's `reject` input names, none for a push, a pull request or a manual run without it.
 */
export const rejectedReference = (event: ReleaseEvent) => {
  return ReleaseEventSchema.match(event, {
    dispatch: ({ reject }) => {
      return Option.fromUndefinedOr(reject);
    },
    pull_request: () => {
      return Option.none<VersionReference>();
    },
    push: () => {
      return Option.none<VersionReference>();
    },
  });
};

/**
 * Whether a run is a manual dry run, which writes nothing.
 */
export const isDryRun = (event: ReleaseEvent) => {
  return ReleaseEventSchema.match(event, {
    dispatch: ({ dryRun }) => {
      return dryRun === true;
    },
    pull_request: Function.constFalse,
    push: Function.constFalse,
  });
};
