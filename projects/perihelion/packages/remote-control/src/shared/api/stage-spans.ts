import { Cause, Effect, Exit, Function, Option } from 'effect';

import type { StageFunction } from '#src/shared/model/stage-object.ts';

/**
 * What a span says of an operation that calls a function of the stage actor.
 */
export const functionAttributes = (functionName: StageFunction) => {
  return {
    'stage.function': functionName,
  };
};

/**
 * What a span says of the HTTP connection to Remote Control.
 */
export const HTTP_ATTRIBUTES = {
  'stage.connection': 'http',
};

/**
 * What a span says of the WebSocket connection to Remote Control.
 */
export const WEB_SOCKET_ATTRIBUTES = {
  'stage.connection': 'websocket',
};

/**
 * What every failure of the client has: the name of its kind.
 */
interface Tagged {
  readonly _tag: string;
}

/**
 * The outcome of a cause: the tag of its failure, or whether it was interrupted or died.
 */
const outcomeOfCause = (cause: Cause.Cause<Tagged>) => {
  if (Cause.hasInterruptsOnly(cause)) {
    return 'Interrupted';
  }

  return Option.match(Cause.findErrorOption(cause), {
    onNone: Function.constant('Defect'),
    onSome: ({ _tag }) => {
      return _tag;
    },
  });
};

/**
 * Notes on the current span how an effect ends: `Success`, the tag of its failure, `Interrupted` or `Defect`. It holds
 * no word of a failure's message, which may quote the command.
 */
export const withOutcome = <Value, Failure extends Tagged, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
  return Effect.onExit(effect, (exit) => {
    return Effect.annotateCurrentSpan(
      'stage.outcome',
      Exit.match(exit, {
        onFailure: outcomeOfCause,
        onSuccess: Function.constant('Success'),
      }),
    );
  });
};
