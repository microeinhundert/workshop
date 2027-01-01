// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Duration, Schema } from 'effect';

import { atLeast, between } from '#src/shared/model/measure-range.ts';
import { BEATS_PER_BAR, FASTEST_TEMPO, LONGEST_SCORE, LONGEST_SHOW, MOST_ACTS, MOST_BEATS, MOST_TRACKS } from '#src/shared/model/show-limits.ts';

/**
 * How long the built-in Score lasts before it loops: 90 seconds, six Acts of 32 beats at 128 BPM.
 */
export const SHOW_LENGTH = Duration.seconds(90);

/**
 * A moment of the Score in seconds from its start, 0 to the 900 of the longest one, both ends included.
 */
export const ScoreSeconds = Schema.Finite.check(between(0, LONGEST_SCORE)).pipe(Schema.brand('ScoreSeconds'));

/**
 * A moment of the Score in seconds.
 */
export type ScoreSeconds = typeof ScoreSeconds.Type;

/**
 * A moment or a length of time in the whole Show, its Tracks and the pauses between
 * them, seconds, 0 to the 5400 of the longest one, both ends included.
 */
export const ShowSeconds = Schema.Finite.check(between(0, LONGEST_SHOW)).pipe(Schema.brand('ShowSeconds'));

/**
 * A moment or a length of time in the whole Show, in seconds.
 */
export type ShowSeconds = typeof ShowSeconds.Type;

/**
 * A Track's place in the Show, 0 to 99.
 */
export const TrackIndex = Schema.Int.check(between(0, MOST_TRACKS - 1)).pipe(Schema.brand('TrackIndex'));

/**
 * A Track's place in the Show.
 */
export type TrackIndex = typeof TrackIndex.Type;

/**
 * The moment the transport moves to, seconds, any finite number: the stage wraps a moment
 * outside the built-in Show into its loop, and takes one past a Track's end for that end.
 */
export const TransportSeconds = Schema.Finite.pipe(Schema.brand('TransportSeconds'));

/**
 * The moment the transport moves to, in seconds.
 */
export type TransportSeconds = typeof TransportSeconds.Type;

/**
 * A length of time within the Score, seconds, 0 to the 900 of
 * the longest one: how long an effect runs, how long since it fired.
 */
export const Seconds = Schema.Finite.check(between(0, LONGEST_SCORE)).pipe(Schema.brand('Seconds'));

/**
 * A length of time within the Score, in seconds.
 */
export type Seconds = typeof Seconds.Type;

/**
 * An Act of the Score, 0 to 63.
 */
export const ActIndex = Schema.Int.check(between(0, MOST_ACTS - 1)).pipe(Schema.brand('ActIndex'));

/**
 * An Act of the Score.
 */
export type ActIndex = typeof ActIndex.Type;

/**
 * A beat of the Score with its fraction, 0 to 4500.
 */
export const Beat = Schema.Finite.check(between(0, MOST_BEATS)).pipe(Schema.brand('Beat'));

/**
 * A beat of the Score with its fraction.
 */
export type Beat = typeof Beat.Type;

/**
 * A bar of the Score, 0 to 1124.
 */
export const BarIndex = Schema.Int.check(between(0, MOST_BEATS / BEATS_PER_BAR - 1)).pipe(Schema.brand('BarIndex'));

/**
 * A Phrase of the Score, 0 to 4499: the shortest lasts a beat.
 */
export const PhraseIndex = Schema.Int.check(between(0, MOST_BEATS - 1)).pipe(Schema.brand('PhraseIndex'));

/**
 * The beats into a Phrase, 0 to 4500; the answer Cue of the built-in Score runs from beat 8.
 */
export const PhraseBeat = Schema.Finite.check(between(0, MOST_BEATS)).pipe(Schema.brand('PhraseBeat'));

/**
 * The beats since the answer Cue began, -8 to 8, negative before it.
 */
export const CueBeat = Schema.Finite.check(between(-8, 8)).pipe(Schema.brand('CueBeat'));

/**
 * The tempo the stage plays at, beats per minute, zero or more: the Score's
 * 128 times the transport's rate, unless the show clock is programmed.
 */
export const Tempo = Schema.Finite.check(atLeast(0)).pipe(Schema.brand('Tempo'));

/**
 * A tempo in beats per minute.
 */
export type Tempo = typeof Tempo.Type;

/**
 * The tempo programmed on the show clock, the one every Look reads, 0 to 300 beats per minute.
 */
export const ClockTempo = Schema.Finite.check(between(0, FASTEST_TEMPO)).pipe(Schema.brand('ClockTempo'));

/**
 * The tempo programmed on the show clock.
 */
export type ClockTempo = typeof ClockTempo.Type;

/**
 * How fast the transport plays, a multiple of real time, 0 to 8: 1 plays the Score at its 128 BPM.
 */
export const Rate = Schema.Finite.check(between(0, 8)).pipe(Schema.brand('Rate'));

/**
 * How fast the transport plays.
 */
export type Rate = typeof Rate.Type;
