// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { Rate, TransportSeconds } from '#src/shared/model/show-measures.ts';

/**
 * What the transport does from now on (`setTransport`): the moment of the Show it jumps to, in
 * seconds (wrapped into the built-in one's length, and held to a Track's), whether it plays on from
 * there, and its rate, a multiple of real time. Without a moment it stays where it is, in the
 * Opening or in the Show, which is how a client pauses and resumes; playing a Show that is over
 * starts it again. A field's `default` is what the stage takes where a request leaves the field out.
 */
export const StageTransport = Schema.Struct({
  isPlaying: Schema.Boolean.annotate({
    default: true,
    description: 'Whether it plays on from there. Held, the Show stands still while the Rig’s devices run on: a strobe keeps flashing and a gobo keeps turning.',
  }),
  rate: Rate.annotate({
    description: 'How fast the Show plays, a multiple of real time. 1 is the Score’s 128 BPM and what the Stage starts with, so 120/128 (0.9375) plays it at 120 BPM. Left out, the rate stays as it is.',
  }).pipe(Schema.optionalKey),
  seconds: TransportSeconds.annotate({
    description:
      'The moment of the Show to jump to, seconds. The built-in Show loops at its end, at 90, so a moment outside it is wrapped into it. A Show with a Track ends with it, so a later moment is its end. Any moment, 0 too, ends an Opening that plays. Left out, the transport stays where it is, and a Show that is over and is to play starts again as it was started last.',
  }).pipe(Schema.optionalKey),
});

/**
 * What the transport does from now on.
 */
export type StageTransport = typeof StageTransport.Type;
