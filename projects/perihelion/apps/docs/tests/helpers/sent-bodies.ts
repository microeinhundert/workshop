import { provideBuilt } from '@microeinhundert/effect-kit';
import { RemoteControl, type RemoteRequest, StageRemote } from '@microeinhundert/perihelion-remote-control';
import { sessionQuotes } from '@microeinhundert/perihelion-remote-control/testing';
import { Array, Effect, Layer, Option, Ref, Schema } from 'effect';

/**
 * Whether a request's body calls the function named.
 */
const callsFunction = (functionName: string) => {
  const isCall = Schema.is(
    Schema.Struct({
      functionName: Schema.Literal(functionName),
    }),
  );

  return ({ body }: RemoteRequest) => {
    return Option.exists(body, isCall);
  };
};

/**
 * Whether a request asks for the version of the stage's API, which the client does before its first command.
 */
const asksVersion = callsFunction('GetApi');

/**
 * Whether a request asks for the stage's state.
 */
const asksState = callsFunction('GetState');

/**
 * Whether a request asks which flashes of a Score are left out.
 */
const asksFlashesLeftOut = callsFunction('GetFlashesLeftOut');

/**
 * What a stage answered to a request: its version, its state, the flashes of a Score it leaves out, the moment,
 * or, to a command, that it plays it as asked, which the client reads of the commands that program lights.
 */
const recordedAnswerTo = Effect.map(sessionQuotes, ({ api, firstState, flashesLeftOut, readSeconds }) => {
  return (request: RemoteRequest) => {
    if (asksVersion(request)) {
      return api;
    }

    if (asksState(request)) {
      return firstState;
    }

    if (asksFlashesLeftOut(request)) {
      return flashesLeftOut;
    }

    if (request.route !== '/remote/object/property') {
      return {
        ReturnValue: {
          FlashForecast: 'NoneHeldBack',
        },
      };
    }

    return readSeconds;
  };
});

/**
 * The bodies an example of the client sends to a stage that answers as the recorded
 * one did, the question for the version it asks before its first command included.
 */
export const bodiesSentBy = Effect.fnUntraced(function* <Value, Failure>(example: Effect.Effect<Value, Failure, StageRemote>) {
  const requests = yield* Ref.make<readonly RemoteRequest[]>([]);
  const answerTo = yield* recordedAnswerTo;

  const remoteControl = Layer.succeed(
    RemoteControl,
    RemoteControl.of({
      send: (request) => {
        return Ref.update(requests, Array.append(request)).pipe(
          Effect.as({
            body: Option.some(answerTo(request)),
            status: 200,
          }),
        );
      },
    }),
  );

  yield* example.pipe(provideBuilt(StageRemote.layerNoDeps.pipe(Layer.provide(remoteControl))));

  const sent = yield* Ref.get(requests);

  return Array.flatMap(sent, (request) => {
    return Option.toArray(request.body);
  });
});
