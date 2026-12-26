import { Effect, Function, Match, Option, Result, Schema } from 'effect';

import { refusalText } from '#src/shared/api/command-refusal.ts';
import { Refusal } from '#src/shared/api/refusal-wire.ts';
import { RemoteAnswerUnreadable, RemoteCallRefused, RemoteCommandInvalid, RemoteCommandRefused, type RemoteControlUnreachable, type StageVersionUnsupported } from '#src/shared/model/remote-control-failures.ts';
import type { RemoteRequest, RemoteResponse } from '#src/shared/model/remote-control.ts';
import { COMMAND_PARAMETER, STAGE_OBJECT_PATH, type StageFunction } from '#src/shared/model/stage-object.ts';

/**
 * What a request to the stage goes through, by what its sending fails with: the connection to Remote Control itself, or
 * a {@link StageConnection}.
 */
interface Sender<Failure> {
  readonly send: (request: RemoteRequest) => Effect.Effect<RemoteResponse, Failure>;
}

/**
 * What a request fails with that goes only to a stage of the client's own version: what the question for the version
 * fails with, or that the version is another.
 */
export type StageRequestFailure = RemoteAnswerUnreadable | RemoteCallRefused | RemoteCommandRefused | RemoteControlUnreachable | StageVersionUnsupported;

/**
 * The connection the stage's operations go through, which sends a request only to a stage of the client's own version.
 */
export type StageConnection = Sender<StageRequestFailure>;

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
 * The failure of a refusal: `RemoteCommandRefused` naming the field where the stage's guard refused one (403, with the
 * field as its own key), and `RemoteCallRefused` with the status and Remote Control's reason otherwise. The field is
 * read from its key alone, never from the reason's words, so a reworded reason cannot change it.
 */
const refusalOf = (what: string, status: number, body: Option.Option<Schema.Json>) => {
  const refusal = refusalIn(body);
  const reason = refusal.errorMessage;

  return Option.filter(Option.fromUndefinedOr(refusal.field), () => {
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
export const accepted = Effect.fnUntraced(function* <Failure>(sender: Sender<Failure>, what: string, request: RemoteRequest) {
  const response = yield* sender.send(request);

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
 * Writes a command as the stage actor takes it, by the schema of its struct. A field the struct does not have fails, as
 * the stage refuses it: left out in silence, a misspelt one would look as if it had been taken.
 */
export const commandEncoder = <Command, Encoded>(wire: Schema.Codec<Command, Encoded>) => {
  return Schema.encodeEffect(wire, {
    onExcessProperty: 'error',
  });
};

/**
 * Calls a command function of the stage actor with its command as its encoder writes it: it fails with
 * `RemoteCommandInvalid` before sending anything where the stage cannot take the command, calls the function and gives
 * the body of its answer.
 */
export const sendCommand = Effect.fnUntraced(function* (stageConnection: StageConnection, functionName: StageFunction, encoding: Effect.Effect<Schema.Json, Schema.SchemaError>) {
  const encoded = yield* encoding.pipe(
    Effect.mapError(({ issue }) => {
      return RemoteCommandInvalid.make({
        message: `The stage cannot take this ${functionName}: ${refusalText(issue)}`,
      });
    }),
  );

  return yield* accepted(
    stageConnection,
    functionName,
    stageCall(functionName, {
      [COMMAND_PARAMETER]: encoded,
    }),
  );
});
