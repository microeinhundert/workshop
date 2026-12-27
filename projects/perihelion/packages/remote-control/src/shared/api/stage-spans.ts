import { SENTRY_OP_ATTRIBUTE } from '@microeinhundert/sentry';
import { Cause, Effect, Exit, Function, Option } from 'effect';

import type { StageFunction } from '#src/shared/model/stage-object.ts';

/**
 * The span of an operation of the stage remote, which names itself what it asks for.
 */
export const OPERATION_SPAN = {
  attributes: {
    [SENTRY_OP_ATTRIBUTE]: 'rpc',
  },
};

/**
 * The span of an operation that calls a function of the stage actor.
 */
export const functionSpan = (functionName: StageFunction) => {
  return {
    attributes: {
      ...OPERATION_SPAN.attributes,
      'stage.function': functionName,
    },
  };
};

/**
 * The span of what goes over the HTTP connection to Remote Control.
 */
export const HTTP_SPAN = {
  attributes: {
    [SENTRY_OP_ATTRIBUTE]: 'http.client',
    'stage.connection': 'http',
  },
};

/**
 * The span of what goes over the WebSocket connection to Remote Control.
 */
export const WEB_SOCKET_SPAN = {
  attributes: {
    [SENTRY_OP_ATTRIBUTE]: 'websocket.client',
    'stage.connection': 'websocket',
  },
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
