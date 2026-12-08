import { Schema } from 'effect';

/**
 * What started a run, the planner's third input: a push to a branch, which releases the Project's versioned targets
 * when the branch is the default one. Pull requests, manual runs and their inputs join with the lanes that take them,
 * which makes this a union.
 */
export const ReleaseEventSchema = Schema.TaggedStruct('push', {
  branch: Schema.NonEmptyString,
});

/**
 * A release event.
 */
export type ReleaseEvent = typeof ReleaseEventSchema.Type;
