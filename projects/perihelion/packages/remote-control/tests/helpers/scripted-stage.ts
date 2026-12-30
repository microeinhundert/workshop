import { provideBuilt } from '@microeinhundert/effect-kit';
import { Array, Effect, Layer, Option, Predicate, Schema } from 'effect';

import type { WireFlashForecast } from '#src/shared/api/flashes-wire.ts';
import { StageRemote } from '#src/shared/api/stage-remote.ts';
import type { RemoteRequest, RemoteResponse } from '#src/shared/model/remote-control.ts';
import { STAGE_API_VERSION } from '#src/shared/model/stage-api.ts';
import { answered, scriptedRemoteControl } from '#tests/helpers/scripted-remote-control.ts';

/**
 * The object path of the stage actor every call names.
 */
export const STAGE = '/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage';

/**
 * What a stage of the client's own version answers to `GetApi`.
 */
const OWN_VERSION = answered(200, {
  ReturnValue: {
    Version: STAGE_API_VERSION,
    WebSocketMessages: [],
  },
});

/**
 * Whether a body calls `GetApi`.
 */
const callsGetApi = Schema.is(
  Schema.Struct({
    functionName: Schema.Literal('GetApi'),
  }),
);

/**
 * Whether a request asks for the version of the stage's API.
 */
export const isVersionRequest = ({ body }: RemoteRequest) => {
  return Option.exists(body, callsGetApi);
};

/**
 * Runs the operation of the stage remote the function picks against a stage of any version, a Remote Control that
 * answers every request as the script says, `GetApi` too, and gives its result with every request it sent.
 */
export const againstAnyStage = Effect.fnUntraced(function* <Value, Failure>(operation: (stageRemote: StageRemote['Service']) => Effect.Effect<Value, Failure>, answer: (request: RemoteRequest) => RemoteResponse) {
  const remote = yield* scriptedRemoteControl(answer);

  const result = yield* Effect.gen(function* () {
    const stageRemote = yield* StageRemote;

    return yield* operation(stageRemote);
  }).pipe(provideBuilt(StageRemote.layerNoDeps.pipe(Layer.provide(remote.layer))));

  const requests = yield* remote.requests;

  return {
    requests,
    result,
  };
});

/**
 * Runs the operation of the stage remote the function picks against a stage of the
 * client's own version, which answers every request as the script says, and gives
 * its result with the requests it sent, the question for the version left out.
 */
export const againstRemote = Effect.fnUntraced(function* <Value, Failure>(operation: (stageRemote: StageRemote['Service']) => Effect.Effect<Value, Failure>, answer: (request: RemoteRequest) => RemoteResponse) {
  const { requests, result } = yield* againstAnyStage(operation, (request) => {
    if (isVersionRequest(request)) {
      return OWN_VERSION;
    }

    return answer(request);
  });

  return {
    requests: Array.filter(requests, Predicate.not(isVersionRequest)),
    result,
  };
});

/**
 * Every request answered as a call without a return value.
 */
export const accepted = () => {
  return answered(200, {});
};

/**
 * Every request answered as a command that programs lights: with what the stage expects of the limit on flicker.
 */
export const programmed = (forecast: typeof WireFlashForecast.Encoded) => {
  return () => {
    return answered(200, {
      ReturnValue: {
        FlashForecast: forecast,
      },
    });
  };
};
