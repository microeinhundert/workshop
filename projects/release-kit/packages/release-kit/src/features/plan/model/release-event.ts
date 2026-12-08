import { Schema } from 'effect';

import { VersionReferenceSchema } from '#src/features/approval/model/version-reference.ts';

/**
 * What started a run, the planner's third input: a `push` to a branch, which releases the Project's versioned targets
 * when the branch is the default one, or a manual run (`dispatch`) on a branch, which releases as a push to it does.
 * A manual run's `reject` input, a `<package>@<version>` reference, records the rejection of a version a maintainer
 * rejected on npmjs.com, which the run records before it plans. Pull requests and the inputs of other lanes join with
 * the lanes that take them.
 */
export const ReleaseEventSchema = Schema.TaggedUnion({
  dispatch: {
    branch: Schema.NonEmptyString,
    reject: VersionReferenceSchema.pipe(Schema.optionalKey),
  },
  push: {
    branch: Schema.NonEmptyString,
  },
});

/**
 * A release event.
 */
export type ReleaseEvent = typeof ReleaseEventSchema.Type;
