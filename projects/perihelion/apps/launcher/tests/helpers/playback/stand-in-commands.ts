import { Effect, Function, Match, Schema } from 'effect';

import { openingFields, skippedFields, startedFields } from '#tests/helpers/playback/stand-in-opening.ts';

/**
 * A command that changes the stage's state, by the function it calls, and the state it finds.
 */
export interface StateCommand {
  readonly command: Schema.JsonObject;
  readonly functionName: 'SetFlashes' | 'SetTransport' | 'SkipOpening' | 'StartShow';
  readonly state: Schema.JsonObject;
}

/**
 * The fields of a `SetTransport` command: the moment and the rate, each left out or inside an object of its own name.
 */
const decodeMove = Schema.decodeUnknownEffect(
  Schema.Struct({
    bIsPlaying: Schema.Boolean,
    Rate: Schema.optionalKey(
      Schema.Struct({
        Rate: Schema.Finite,
      }),
    ),
    Seconds: Schema.optionalKey(
      Schema.Struct({
        Seconds: Schema.Finite,
      }),
    ),
  }),
);

/**
 * The fields of a `SetFlashes` command, each inside an object of its own name, as an optional field is written.
 */
const decodeFlashes = Schema.decodeUnknownEffect(
  Schema.Struct({
    bAreSoftened: Schema.Struct({
      bAreSoftened: Schema.Boolean,
    }),
    bIsWarningGiven: Schema.Struct({
      bIsWarningGiven: Schema.Boolean,
    }),
  }),
);

/**
 * Answers the warning of the flashes as the stage does: the Show that waited for it plays on.
 */
const flashesFields = Effect.fnUntraced(function* (command: Schema.JsonObject) {
  const { bAreSoftened, bIsWarningGiven } = yield* decodeFlashes(command);

  return {
    bAreFlashesSoftened: bAreSoftened.bAreSoftened,
    bIsFlashWarningGiven: bIsWarningGiven.bIsWarningGiven,
    bIsPlaying: true,
  };
});

/**
 * Moves the transport as the stage does: where no moment or no rate is named, it stays as it is, and a moment ends the
 * Opening.
 */
const transportFields = Effect.fnUntraced(function* (command: Schema.JsonObject) {
  const { bIsPlaying, Rate, Seconds } = yield* decodeMove(command);

  return {
    ...Rate,
    ...Seconds,
    ...(Seconds && openingFields(0)),
    bIsPlaying,
  };
});

/**
 * The fields of the state a command changes, with what they are after it.
 */
export const commandFields = ({ command, functionName, state }: StateCommand) => {
  return Match.value(functionName).pipe(
    Match.withReturnType<Effect.Effect<Schema.JsonObject, Schema.SchemaError>>(),
    Match.when('SetFlashes', Function.constant(flashesFields(command))),
    Match.when('SetTransport', Function.constant(transportFields(command))),
    Match.when('SkipOpening', Function.constant(skippedFields(state))),
    Match.when('StartShow', Function.constant(startedFields(command))),
    Match.exhaustive,
  );
};
