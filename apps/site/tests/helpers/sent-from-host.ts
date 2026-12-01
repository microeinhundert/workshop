import { Effect, type Schema } from 'effect';

/**
 * Delivers a message to a widget as the MCP Apps host frame would, the frame being the test window itself.
 */
export const sendFromHost = (data: Schema.Json) => {
  return Effect.sync(() => {
    globalThis.dispatchEvent(
      new MessageEvent('message', {
        data,
        source: globalThis.parent,
      }),
    );
  });
};
