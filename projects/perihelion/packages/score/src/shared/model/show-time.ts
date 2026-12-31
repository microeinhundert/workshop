import { between, MOST_BEATS } from '@microeinhundert/perihelion-remote-control';
import { Schema } from 'effect';

/**
 * The slowest tempo a Grid takes, beats a minute.
 */
export const SLOWEST_TEMPO = 20;

/**
 * The shortest a Clip lasts, beats: a sixty-fourth note.
 */
export const SHORTEST_CLIP = 1 / 16;

/**
 * How far two beats may lie apart and still be one: a triplet written with
 * three decimals adds up to within it, and it is under a step of the Desk.
 */
export const BEAT_TOLERANCE = 0.002;

/**
 * A place in a Show, beats from its start.
 */
export const ShowBeat = Schema.Finite.check(between(0, MOST_BEATS)).pipe(Schema.brand('ShowBeat'));

/**
 * A place in a Show, beats from its start.
 */
export type ShowBeat = typeof ShowBeat.Type;

/**
 * How long a Clip lasts, beats.
 */
export const ClipBeats = Schema.Finite.check(between(SHORTEST_CLIP, MOST_BEATS)).pipe(Schema.brand('ClipBeats'));

/**
 * How far into what it plays a Clip starts, beats.
 */
export const OffsetBeats = Schema.Finite.check(between(0, MOST_BEATS)).pipe(Schema.brand('OffsetBeats'));

/**
 * How long a fade takes, beats.
 */
export const FadeBeats = Schema.Finite.check(between(0, MOST_BEATS)).pipe(Schema.brand('FadeBeats'));

/**
 * How long an Act or a phrase lasts, whole beats.
 */
export const WholeBeats = Schema.Int.check(between(1, MOST_BEATS)).pipe(Schema.brand('WholeBeats'));
