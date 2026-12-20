import { Schema } from 'effect';

import { Rate, ShowSeconds } from '#src/shared/model/show-measures.ts';

/**
 * Where the Show stands on the Score and how it moves on (`setTransport`): the moment in seconds, whether it plays on
 * from there, and its rate, a multiple of real time.
 */
export const StageTransport = Schema.Struct({
  isPlaying: Schema.Boolean,
  rate: Rate,
  seconds: ShowSeconds,
});

/**
 * Where the Show stands and how it moves on.
 */
export type StageTransport = typeof StageTransport.Type;
