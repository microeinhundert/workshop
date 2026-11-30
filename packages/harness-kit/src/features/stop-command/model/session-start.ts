import { Array, Option, pipe, Schema, String } from 'effect';

/**
 * How many lines of a transcript are read for its first timestamp.
 */
const START_LINES = 50;

/**
 * A transcript line with a timestamp; decoding ignores every other field.
 */
const TimestampedLineSchema = Schema.Struct({
  timestamp: Schema.String,
});

/**
 * Reads a transcript line as a timestamped one, if it is one.
 */
const decodeTimestamped = Schema.decodeUnknownOption(Schema.fromJsonString(TimestampedLineSchema));

/**
 * A timestamp git can read as a date: `YYYY-MM-DDTHH:MM:SS`, then anything.
 */
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/u;

/**
 * When the session started: the first timestamp in the first 50 lines of its transcript, when it reads as a date and
 * time; none otherwise, so the stop check falls back to its next diff base.
 */
export const sessionStartTime = (transcript: string) => {
  return pipe(
    transcript,
    String.split('\n'),
    Array.take(START_LINES),
    Array.findFirst((line) => {
      return Option.map(decodeTimestamped(line), (decoded) => {
        return decoded.timestamp;
      });
    }),
    Option.filter((timestamp) => {
      return DATE_TIME.test(timestamp);
    }),
  );
};
