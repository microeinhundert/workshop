import type { Effect } from 'effect';

/**
 * What an effect is run through that may be interrupted within one that may not.
 */
export type Restore = <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) => Effect.Effect<Success, Failure, Requirements>;
