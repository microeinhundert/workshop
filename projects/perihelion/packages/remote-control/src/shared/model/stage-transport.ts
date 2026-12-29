// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { Rate, TransportSeconds } from '#src/shared/model/show-measures.ts';

/**
 * Where the Show stands on the Score and how it moves on (`setTransport`): the moment in seconds (wrapped into the
 * Score's 90), whether it plays on from there, and its rate, a multiple of real time. A field's `default` is what the
 * stage takes where a request leaves the field out; the client always writes every field.
 */
export const StageTransport = Schema.Struct({
  isPlaying: Schema.Boolean.annotate({
    default: true,
    description: 'Whether the Show plays on from the moment. Held, the Show stands still while the Rig’s devices run on: a strobe keeps flashing and a gobo keeps turning.',
  }),
  rate: Rate.annotate({
    default: Rate.make(1),
    description: 'How fast it plays, a multiple of real time. 1 is the Score’s 128 BPM, so 120/128 (0.9375) plays it at 120 BPM.',
  }),
  seconds: TransportSeconds.annotate({
    default: TransportSeconds.make(2.8),
    description: 'The moment of the Score to move to, seconds. The Score is 90 seconds long and loops, so a moment outside it is wrapped into it.',
  }),
});

/**
 * Where the Show stands and how it moves on.
 */
export type StageTransport = typeof StageTransport.Type;
