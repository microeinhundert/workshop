import { Function, Option, Schema } from 'effect';

/**
 * A component's mutation progress: idle, busy while a mutation is in flight, or failed for the reason the last
 * attempt gave.
 */
export const MutationProgressSchema = Schema.TaggedUnion({
  Busy: {},
  Failed: {
    reason: Schema.String,
  },
  Idle: {},
});

/**
 * A component's mutation progress.
 */
export type MutationProgress = typeof MutationProgressSchema.Type;

/**
 * Progress before any attempt, and after one succeeded.
 */
export const IDLE: MutationProgress = MutationProgressSchema.cases.Idle.make({});

/**
 * Progress while a mutation is in flight; an earlier failure is cleared.
 */
export const BUSY: MutationProgress = MutationProgressSchema.cases.Busy.make({});

/**
 * Progress after an attempt failed for the given reason.
 */
export const failedFor = (reason: string): MutationProgress => {
  return MutationProgressSchema.cases.Failed.make({
    reason,
  });
};

/**
 * Whether a mutation is in flight.
 */
export const isBusy = (progress: MutationProgress) => {
  return MutationProgressSchema.guards.Busy(progress);
};

/**
 * Why the last attempt failed, if it did.
 */
export const progressFailure = MutationProgressSchema.match({
  Busy: Function.constant(Option.none<string>()),
  Failed: ({ reason }) => {
    return Option.some(reason);
  },
  Idle: Function.constant(Option.none<string>()),
});

/**
 * Forgets the failure of the last attempt; a mutation in flight stays busy.
 */
export const withoutFailure = MutationProgressSchema.match({
  Busy: Function.constant(BUSY),
  Failed: Function.constant(IDLE),
  Idle: Function.constant(IDLE),
});
