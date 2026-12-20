import { Effect, Function, Match, Option, Schema } from 'effect';

import { RemoteAnswerUnreadable, RemoteCallRefused, RemoteCommandInvalid } from '#src/shared/model/remote-control-failures.ts';
import type { RemoteControlPort, RemoteRequest, RemoteResponse } from '#src/shared/model/remote-control.ts';
import { COMMAND_PARAMETER, STAGE_OBJECT_PATH, type StageFunction } from '#src/shared/model/stage-object.ts';

/**
 * The reason Remote Control gives for refusing a request.
 */
const decodeRefusal = Schema.decodeUnknownOption(
  Schema.Struct({
    errorMessage: Schema.String,
  }),
);

/**
 * The reason in a refusal's body, or a note that it gave none.
 */
const refusalReason = (body: Option.Option<Schema.Json>) => {
  return Option.flatMap(body, decodeRefusal).pipe(
    Option.match({
      onNone: Function.constant('no reason given'),
      onSome: (refusal) => {
        return refusal.errorMessage;
      },
    }),
  );
};

/**
 * The body of an answer, or `RemoteCallRefused` with Remote Control's reason where its status is no success.
 */
const requireAccepted = (what: string, response: RemoteResponse) => {
  return Match.value(response.status).pipe(
    Match.when(200, () => {
      return Effect.succeed(response.body);
    }),
    Match.orElse((status) => {
      return Effect.fail(
        RemoteCallRefused.make({
          message: `Remote Control refused ${what} with ${status}: ${refusalReason(response.body)}`,
          status,
        }),
      );
    }),
  );
};

/**
 * Sends a request and gives the body of its answer, failing with `RemoteCallRefused` where it was refused.
 */
export const accepted = Effect.fnUntraced(function* (remoteControl: RemoteControlPort, what: string, request: RemoteRequest) {
  const response = yield* remoteControl.send(request);

  return yield* requireAccepted(what, response);
});

/**
 * Reads an answer's body with the decoder, failing with `RemoteAnswerUnreadable` naming what was asked where it does
 * not fit.
 */
export const readAnswer = <
  Value,
  Failure extends {
    readonly message: string;
  },
>(
  what: string,
  decode: (body: Schema.Json) => Effect.Effect<Value, Failure>,
  body: Option.Option<Schema.Json>,
) => {
  return decode(Option.getOrNull(body)).pipe(
    Effect.mapError((error) => {
      return RemoteAnswerUnreadable.make({
        message: `Remote Control answered ${what} with a body the client cannot read: ${error.message}`,
      });
    }),
  );
};

/**
 * A call of a function of the stage actor with its parameters, in the keys Remote Control documents for
 * `/remote/object/call`.
 */
export const stageCall = (functionName: StageFunction, parameters: Schema.JsonObject): RemoteRequest => {
  return {
    body: Option.some({
      functionName,
      generateTransaction: false,
      objectPath: STAGE_OBJECT_PATH,
      parameters,
    }),
    route: '/remote/object/call',
    verb: 'PUT',
  };
};

/**
 * Calls a command function of the stage actor with its command as its encoder writes it: it fails with
 * `RemoteCommandInvalid` before sending anything where the stage cannot take the command, and calls the function.
 */
export const sendCommand = Effect.fnUntraced(function* (remoteControl: RemoteControlPort, functionName: StageFunction, encoding: Effect.Effect<Schema.Json, Schema.SchemaError>) {
  const encoded = yield* encoding.pipe(
    Effect.mapError((error) => {
      return RemoteCommandInvalid.make({
        message: `The stage cannot take this ${functionName}: ${error.message}`,
      });
    }),
  );

  yield* accepted(
    remoteControl,
    functionName,
    stageCall(functionName, {
      [COMMAND_PARAMETER]: encoded,
    }),
  );
});
