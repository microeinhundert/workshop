import { between, Level } from '@microeinhundert/perihelion-remote-control';
import { Schema } from 'effect';

import { LONGEST_SHOW } from '#src/shared/model/show-time.ts';

/**
 * A time in a Track, seconds from the start of its sound.
 */
export const TrackSeconds = Schema.Finite.check(between(0, LONGEST_SHOW)).pipe(Schema.brand('TrackSeconds'));

/**
 * What an Onset sounds like, by the names the Stage reads.
 */
export const OnsetKind = Schema.Literals(['Kick', 'Snare', 'Hat', 'Other']).transform(['kick', 'snare', 'hat', 'other']);

/**
 * What an Onset sounds like.
 */
export type OnsetKind = typeof OnsetKind.Type;

/**
 * The moment a sound of a Track begins.
 */
export const Onset = Schema.Struct({
  kind: OnsetKind.annotate({
    description: 'What it sounds like. A Clip answers the Onsets of one kind.',
  }),
  seconds: TrackSeconds.annotate({
    description: 'When it begins, seconds from the start of the sound.',
  }),
  strength: Level.annotate({
    description: 'How strong it is beside the others of the Track: 1 is the strongest.',
  }),
}).pipe(
  Schema.encodeKeys({
    kind: 'Kind',
    seconds: 'Seconds',
    strength: 'Strength',
  }),
);

/**
 * The moment a sound of a Track begins.
 */
export type Onset = typeof Onset.Type;
