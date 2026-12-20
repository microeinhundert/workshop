import { provideBuilt } from '@microeinhundert/effect-kit';
import { Effect, Layer, Record, type Schema } from 'effect';

import { StageRemote } from '#src/shared/api/stage-remote.ts';
import type { RemoteRequest, RemoteResponse } from '#src/shared/model/remote-control.ts';
import { answered, scriptedRemoteControl } from '#tests/helpers/scripted-remote-control.ts';

/**
 * The object path of the stage actor every call names.
 */
export const STAGE = '/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage';

/**
 * A call of a function of the stage actor with its command, as Remote Control takes it.
 */
export const callOf = (functionName: string, command: Schema.Json) => {
  return {
    FunctionName: functionName,
    GenerateTransaction: false,
    ObjectPath: STAGE,
    Parameters: {
      Command: command,
    },
  };
};

/**
 * An `FLinearColor` as the wire writes it, opaque.
 */
export const wireColour = (red: number, green: number, blue: number) => {
  return Record.fromEntries([
    ['A', 1],
    ['B', blue],
    ['G', green],
    ['R', red],
  ]);
};

/**
 * An `FVector` as the wire writes it.
 */
export const wireVector = (alongX: number, alongY: number, alongZ: number) => {
  return Record.fromEntries([
    ['X', alongX],
    ['Y', alongY],
    ['Z', alongZ],
  ]);
};

/**
 * Runs the operation of the stage remote the function picks against a Remote Control that answers every request as the
 * script says, and gives its result with the requests it sent.
 */
export const againstRemote = Effect.fnUntraced(function* <Value, Failure>(operation: (stageRemote: StageRemote['Service']) => Effect.Effect<Value, Failure>, answer: (request: RemoteRequest) => RemoteResponse) {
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
 * Every request answered as a call without a return value.
 */
export const accepted = () => {
  return answered(200, {});
};
