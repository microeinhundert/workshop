import { SENTRY_OP_ATTRIBUTE } from '@microeinhundert/sentry';
import { Struct } from 'effect';

import { functionAttributes, HTTP_ATTRIBUTES, WEB_SOCKET_ATTRIBUTES } from '#src/shared/api/stage-spans.ts';
import type { StageFunction } from '#src/shared/model/stage-object.ts';

/**
 * The span, with the operation Sentry groups it by, of an operation of the stage remote, which names itself what it
 * asks for.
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
    attributes: Struct.assign(OPERATION_SPAN.attributes, functionAttributes(functionName)),
  };
};

/**
 * The span of what goes over the HTTP connection to Remote Control.
 */
export const HTTP_SPAN = {
  attributes: {
    [SENTRY_OP_ATTRIBUTE]: 'http.client',
    ...HTTP_ATTRIBUTES,
  },
};

/**
 * The span of what goes over the WebSocket connection to Remote Control.
 */
export const WEB_SOCKET_SPAN = {
  attributes: {
    [SENTRY_OP_ATTRIBUTE]: 'websocket.client',
    ...WEB_SOCKET_ATTRIBUTES,
  },
};
