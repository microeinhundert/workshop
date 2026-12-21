import { Duration, Schema } from 'effect';

/**
 * How long the Score lasts before it loops: 90 seconds, six Acts of 32 beats at 128 BPM.
 */
export const SHOW_LENGTH = Duration.seconds(90);

/**
 * How many Acts the Score has, numbered from 0.
 */
export const ACT_COUNT = 6;

/**
 * How many beats the Score has: six Acts of 32.
 */
const BEAT_COUNT = 192;

/**
 * A moment of the Score in seconds, from its start to the loop at {@link SHOW_LENGTH}, both ends included.
 */
export const ShowSeconds = Schema.Finite.check(
  Schema.isBetween({
    maximum: Duration.toSeconds(SHOW_LENGTH),
    minimum: 0,
  }),
).pipe(Schema.brand('ShowSeconds'));

/**
 * A moment of the Score in seconds.
 */
export type ShowSeconds = typeof ShowSeconds.Type;

/**
 * The moment the transport moves to, seconds, any finite number: the stage wraps a moment outside 0 to 90 into the
 * Score's loop.
 */
export const TransportSeconds = Schema.Finite.pipe(Schema.brand('TransportSeconds'));

/**
 * The moment the transport moves to, in seconds.
 */
export type TransportSeconds = typeof TransportSeconds.Type;

/**
 * A length of time within the Score, seconds, 0 to its 90: how long an effect runs, how long since it fired.
 */
export const Seconds = Schema.Finite.check(
  Schema.isBetween({
    maximum: Duration.toSeconds(SHOW_LENGTH),
    minimum: 0,
  }),
).pipe(Schema.brand('Seconds'));

/**
 * A length of time within the Score, in seconds.
 */
export type Seconds = typeof Seconds.Type;

/**
 * An Act of the Score, 0 to 5.
 */
export const ActIndex = Schema.Int.check(
  Schema.isBetween({
    maximum: ACT_COUNT - 1,
    minimum: 0,
  }),
).pipe(Schema.brand('ActIndex'));

/**
 * An Act of the Score.
 */
export type ActIndex = typeof ActIndex.Type;

/**
 * A beat of the Score with its fraction, from 0 to its 192nd, where it loops.
 */
export const Beat = Schema.Finite.check(
  Schema.isBetween({
    maximum: BEAT_COUNT,
    minimum: 0,
  }),
).pipe(Schema.brand('Beat'));

/**
 * A beat of the Score with its fraction.
 */
export type Beat = typeof Beat.Type;

/**
 * A bar of the Score, 0 to 47.
 */
export const BarIndex = Schema.Int.check(
  Schema.isBetween({
    maximum: BEAT_COUNT / 4 - 1,
    minimum: 0,
  }),
).pipe(Schema.brand('BarIndex'));

/**
 * A Phrase of the Score, 0 to 11.
 */
export const PhraseIndex = Schema.Int.check(
  Schema.isBetween({
    maximum: BEAT_COUNT / 16 - 1,
    minimum: 0,
  }),
).pipe(Schema.brand('PhraseIndex'));

/**
 * The beats into a Phrase, 0 to 16; the answer Cue runs from beat 8.
 */
export const PhraseBeat = Schema.Finite.check(
  Schema.isBetween({
    maximum: 16,
    minimum: 0,
  }),
).pipe(Schema.brand('PhraseBeat'));

/**
 * The beats since the answer Cue began, -8 to 8, negative before it.
 */
export const CueBeat = Schema.Finite.check(
  Schema.isBetween({
    maximum: 8,
    minimum: -8,
  }),
).pipe(Schema.brand('CueBeat'));

/**
 * The tempo the stage plays at, beats per minute, zero or more: the Score's 128 times the transport's rate, unless the
 * show clock is programmed.
 */
export const Tempo = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0)).pipe(Schema.brand('Tempo'));

/**
 * A tempo in beats per minute.
 */
export type Tempo = typeof Tempo.Type;

/**
 * The tempo programmed on the show clock, the one every Look reads, 0 to 300 beats per minute.
 */
export const ClockTempo = Schema.Finite.check(
  Schema.isBetween({
    maximum: 300,
    minimum: 0,
  }),
).pipe(Schema.brand('ClockTempo'));

/**
 * The tempo programmed on the show clock.
 */
export type ClockTempo = typeof ClockTempo.Type;

/**
 * How fast the transport plays, a multiple of real time, 0 to 8: 1 plays the Score at its 128 BPM.
 */
export const Rate = Schema.Finite.check(
  Schema.isBetween({
    maximum: 8,
    minimum: 0,
  }),
).pipe(Schema.brand('Rate'));

/**
 * How fast the transport plays.
 */
export type Rate = typeof Rate.Type;
