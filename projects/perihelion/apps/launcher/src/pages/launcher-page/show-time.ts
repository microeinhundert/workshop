import { OPENING_LENGTH, SHOW_LENGTH } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Clock, Duration, Effect, Function, Number, pipe, Stream, String } from 'effect';

import type { Transport } from '#src/features/playback/model/stage-control.ts';

/**
 * How long the Score is, in seconds.
 */
export const SHOW_SECONDS = Duration.toSeconds(SHOW_LENGTH);

/**
 * How often the moment moves on while the Show plays: often enough that a line as wide as the window moves smoothly.
 */
const TICK = Duration.millis(100);

/**
 * Writes a moment of the Show as minutes and seconds, such as `0:32`.
 */
export const showTime = (seconds: number): string => {
  const whole = Math.floor(seconds);
  const beyondMinute = pipe(`${whole % 60}`, String.padStart(2, '0'));

  return `${Math.floor(whole / 60)}:${beyondMinute}`;
};

/**
 * How much of the Opening has played, from 0 to 1, by the seconds it has left.
 */
export const openingPart = (secondsLeft: number): number => {
  return Number.clamp(1 - secondsLeft / Duration.toSeconds(OPENING_LENGTH), {
    maximum: 1,
    minimum: 0,
  });
};

/**
 * Where the count of the Opening waits, in seconds: just before the Show's first beat.
 */
const LAST_OF_OPENING = -0.001;

/**
 * Where so many seconds after a moment are. The Score begins again at its end.
 * The Opening ends only once the Stage says so, which may take it a moment longer
 * than the count: a pause in between would hold the Opening and not the Show.
 */
const momentAfter = (from: number, passed: number): number => {
  if (from < 0) {
    return Number.min(from + passed, LAST_OF_OPENING);
  }

  return (from + passed) % SHOW_SECONDS;
};

/**
 * The moment the Show is at from now on, in seconds, counted on from where
 * the Stage last said it was: the Stage says so only when something changes.
 */
export const showSeconds = ({ isPlaying, seconds }: Transport): Stream.Stream<number> => {
  if (!isPlaying) {
    return Stream.succeed(seconds);
  }

  // The monotonic clock, which no correction of the computer's time moves.
  return Clock.monotonicTimeNanos.pipe(
    Effect.map((began) => {
      return Stream.tick(TICK).pipe(
        Stream.mapEffect(Function.constant(Clock.monotonicTimeNanos)),
        Stream.map((now) => {
          return momentAfter(seconds, Duration.toSeconds(Duration.nanos(now - began)));
        }),
      );
    }),
    Stream.unwrap,
  );
};
