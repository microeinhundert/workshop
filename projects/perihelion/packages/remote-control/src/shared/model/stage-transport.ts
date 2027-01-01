// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { Rate, TrackIndex, TransportSeconds } from '#src/shared/model/show-measures.ts';

/**
 * What the transport does from now on (`setTransport`): the Track of the Show it jumps to and the moment
 * in it, in seconds (wrapped into the built-in Show's length, and held to a Track's), whether it plays
 * on from there, and its rate, a multiple of real time. Without a Track and a moment it stays where it is,
 * in the Opening or in the Show, which is how a client pauses and resumes; playing a Show that is over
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
      'The moment to jump to, seconds from the start of the Track. The built-in Show loops at its end, at 90, so a moment outside it is wrapped into it. A moment past the end of a Track is its end, where the next Track follows or the Show is over. Any moment, 0 too, ends an Opening that plays. Left out, the transport stays where it is, or goes to the start of the Track that `trackIndex` names, and a Show that is over and is to play starts again as it was started last.',
  }).pipe(Schema.optionalKey),
  trackIndex: TrackIndex.annotate({
    description:
      'The Track of the Show to jump to, counted from 0 in the order of its list. Left out, it is the one that plays. Only the next Track is kept ready, so a jump to another one waits until it is, and what plays goes on meanwhile. An index past the end of the list is refused.',
  }).pipe(Schema.optionalKey),
});

/**
 * What the transport does from now on.
 */
export type StageTransport = typeof StageTransport.Type;
