import { Schema } from 'effect';

import { NonNegative, ShowSeconds } from '#src/shared/model/show-measures.ts';

/**
 * Where the Show stands and how it moves (`SetTransport`): the moment of the Score in seconds, whether it plays, and
 * its rate, 1 for real time and 0 for a held frame.
 */
export const StageTransport = Schema.Struct({
  isPlaying: Schema.Boolean,
  rate: NonNegative,
  seconds: ShowSeconds,
});

/**
 * Where the Show stands and how it moves.
 */
export type StageTransport = typeof StageTransport.Type;
