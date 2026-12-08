import { Schema } from 'effect';

import { VersionReferenceSchema } from '#src/features/approval/model/version-reference.ts';

/**
 * A push to a branch, which releases the Project's versioned targets when the branch is the default one.
 */
export const PushEventSchema = Schema.TaggedStruct('push', {
  branch: Schema.NonEmptyString,
});

/**
 * A manual run of the release workflow on a branch, which releases as a push to it does. Its `reject` input, a
 * `<package>@<version>` reference, records the rejection of a version a maintainer rejected on npmjs.com, which the run
 * records before it plans.
 */
export const DispatchEventSchema = Schema.TaggedStruct('dispatch', {
  branch: Schema.NonEmptyString,
  reject: VersionReferenceSchema.pipe(Schema.optionalKey),
});

/**
 * A manual run.
 */
export type DispatchEvent = typeof DispatchEventSchema.Type;

/**
 * What started a run, the planner's third input: a push or a manual run. Pull requests and the inputs of other lanes
 * join with the lanes that take them.
 */
export const ReleaseEventSchema = Schema.Union([PushEventSchema, DispatchEventSchema]);

/**
 * A release event.
 */
export type ReleaseEvent = typeof ReleaseEventSchema.Type;
