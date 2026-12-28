import { OPENING_LENGTH } from '@microeinhundert/perihelion-remote-control';
import { Duration, Effect, Number, Schema } from 'effect';

/**
 * How much of an Opening still plays once it is skipped, as on the Stage.
 */
const SKIPPED_REST = Duration.millis(900);

/**
 * What the state holds of the Opening.
 */
const decodeOpening = Schema.decodeUnknownEffect(
  Schema.Struct({
    OpeningSecondsLeft: Schema.Finite,
  }),
);

/**
 * What a `StartShow` command says of the Opening.
 */
const decodeStart = Schema.decodeUnknownEffect(
  Schema.Struct({
    bHasOpening: Schema.Boolean,
  }),
);

/**
 * The state's fields with so much of an Opening left; without any, the Show has begun.
 */
export const openingFields = (left: number) => {
  return {
    OpeningSecondsLeft: Number.max(left, 0),
    Phase: left > 0 ? 'Opening' : 'Show',
  };
};

/**
 * How long the Opening still plays by the state, 0 in the Show.
 */
export const openingLeft = Effect.fnUntraced(function* (state: Schema.JsonObject) {
  const { OpeningSecondsLeft } = yield* decodeOpening(state);

  return OpeningSecondsLeft;
});

/**
 * The state's fields once a `StartShow` command is carried out.
 */
export const startedFields = Effect.fnUntraced(function* (command: Schema.JsonObject) {
  const { bHasOpening } = yield* decodeStart(command);

  return {
    ...openingFields(bHasOpening ? Duration.toSeconds(OPENING_LENGTH) : 0),
    bIsPlaying: true,
    Seconds: 0,
  };
});

/**
 * The state's fields once the Opening is skipped. In the Show nothing changes.
 */
export const skippedFields = (state: Schema.JsonObject) => {
  return Effect.map(openingLeft(state), (left) => {
    return openingFields(Number.min(left, Duration.toSeconds(SKIPPED_REST)));
  });
};
