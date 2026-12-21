import { Schema } from 'effect';

import { Rate, TransportSeconds } from '#src/shared/model/show-measures.ts';

/**
 * Where the Show stands on the Score and how it moves on (`setTransport`): the moment in seconds (wrapped into the
 * Score's 90), whether it plays on from there, and its rate, a multiple of real time.
 */
export const StageTransport = Schema.Struct({
  isPlaying: Schema.Boolean,
  rate: Rate,
  seconds: TransportSeconds,
});

/**
 * Where the Show stands and how it moves on.
 */
export type StageTransport = typeof StageTransport.Type;
