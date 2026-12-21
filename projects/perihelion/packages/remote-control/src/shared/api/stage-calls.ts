import { Array, Effect, Function, Match, Option, Result, Schema, String } from 'effect';

import { RemoteAnswerUnreadable, RemoteCallRefused, RemoteCommandInvalid, RemoteCommandRefused } from '#src/shared/model/remote-control-failures.ts';
import type { RemoteControlPort, RemoteRequest, RemoteResponse } from '#src/shared/model/remote-control.ts';
import { COMMAND_PARAMETER, STAGE_OBJECT_PATH, type StageFunction } from '#src/shared/model/stage-object.ts';

/**
 * The body Remote Control refuses a request with: its reason.
 */
const Refusal = Schema.Struct({
  errorMessage: Schema.String,
});

/**
 * The body Remote Control refuses a request with.
 */
type Refusal = typeof Refusal.Type;

/**
 * Reads a refusal's body.
 */
const decodeRefusal = Schema.decodeUnknownOption(Refusal);

/**
 * A refusal whose body gives no reason.
 */
const UNEXPLAINED: Refusal = {
  errorMessage: 'no reason given',
};

/**
 * The refusal in a body, or one that gives no reason.
 */
const refusalIn = (body: Option.Option<Schema.Json>) => {
  return Option.getOrElse(Option.flatMap(body, decodeRefusal), Function.constant(UNEXPLAINED));
};

/**
 * The field of a command a refusal names, the path from `Command` its reason starts with, as the stage's guard words
 * every refusal of a field (`Command.Fixtures[0].Parameters.Pan is 400, outside -270 to 270.`). The stage is to write
 * the field as a key of its own beside the reason (#2443); until it does, the reason's sentence is the one place.
 */
const refusedField = ({ errorMessage }: Refusal) => {
  const field = Array.headNonEmpty(String.split(errorMessage, ' '));

  if (field === COMMAND_PARAMETER || String.startsWith(field, `${COMMAND_PARAMETER}.`)) {
    return Option.some(field);
  }

  return Option.none();
};

/**
 * The failure of a refusal: `RemoteCommandRefused` naming the field where the stage's guard refused one (403), and
 * `RemoteCallRefused` with the status and Remote Control's reason otherwise.
 */
const refusalOf = (what: string, status: number, body: Option.Option<Schema.Json>) => {
  const refusal = refusalIn(body);
  const reason = refusal.errorMessage;

  return Option.filter(refusedField(refusal), () => {
    return status === 403;
  }).pipe(
    Option.match({
      onNone: () => {
        return RemoteCallRefused.make({
          message: `Remote Control refused ${what} with ${status}: ${reason}`,
          status,
        });
      },
      onSome: (field) => {
        return RemoteCommandRefused.make({
          field,
          message: `The stage refused this ${what}: ${reason}`,
        });
      },
    }),
  );
};

/**
 * The body of an answer, or the failure of its refusal where its status is no success.
 */
const requireAccepted = (what: string, response: RemoteResponse) => {
  return Match.value(response.status).pipe(
    Match.when(200, () => {
      return Result.succeed(response.body);
    }),
    Match.orElse((status) => {
      return Result.fail(refusalOf(what, status, response.body));
    }),
  );
};

/**
 * Sends a request and gives the body of its answer, failing with `RemoteCommandRefused` where the stage refused a field
 * of the command and with `RemoteCallRefused` where the request was refused otherwise.
 */
export const accepted = Effect.fnUntraced(function* (remoteControl: RemoteControlPort, what: string, request: RemoteRequest) {
  const response = yield* remoteControl.send(request);

  return yield* Effect.fromResult(requireAccepted(what, response));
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
