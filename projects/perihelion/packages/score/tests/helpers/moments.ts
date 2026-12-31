import { Effect, Schema } from 'effect';

import { exampleJson } from '#tests/helpers/package-files.ts';

/**
 * The names of the rules of the specification that a moment shows.
 */
const Rules = Schema.NonEmptyArray(Schema.String);

/**
 * The worked moments, as their file has them.
 */
const Moments = Schema.Struct({
  Acts: Schema.Array(
    Schema.Struct({
      Act: Schema.String,
      Beat: Schema.Finite,
      CrowdEnergy: Schema.Finite,
      Rules,
    }),
  ),
  Grid: Schema.Array(
    Schema.Struct({
      Beat: Schema.Finite,
      Rules,
      ShowSeconds: Schema.Finite,
      TrackSeconds: Schema.Finite,
    }),
  ),
  Heads: Schema.Array(
    Schema.Struct({
      Beat: Schema.Finite,
      Group: Schema.String,
      Index: Schema.Int,
      Rules,
      Values: Schema.Record(Schema.String, Schema.Finite),
    }),
  ),
  Music: Schema.String,
  Score: Schema.String,
  ShowSeconds: Schema.Finite,
});

/**
 * Reads the worked moments.
 */
export const readMoments = Effect.fnUntraced(function* () {
  const json = yield* exampleJson('moments.json');

  return yield* Schema.decodeUnknownEffect(Moments)(json);
});
