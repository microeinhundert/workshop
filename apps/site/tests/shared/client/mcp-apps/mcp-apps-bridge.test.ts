// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { settled } from '@microeinhundert/test-kit/features/views/lib/component-views.ts';
import { Context, Effect, Fiber, Layer, MutableRef, Option, Stream } from 'effect';

import { McpAppsBridge } from '#src/shared/client/mcp-apps/mcp-apps-bridge.ts';
import { hostedWindow } from '#tests/helpers/hosted-window.ts';
import { postedMethods } from '#tests/helpers/posted-methods.ts';

/**
 * The tool result the host sends for the draft the widget shows.
 */
const TOOL_RESULT = {
  jsonrpc: '2.0',
  method: 'ui/notifications/tool-result',
  params: {
    structuredContent: {
      id: 'draft-2',
    },
  },
};

describe('MCP Apps bridge', () => {
  it.live('gives the tool results the host sends the window', () => {
    return Effect.gen(function* () {
      const { sendFromHost, viewWindow } = yield* hostedWindow;
      const posted = yield* postedMethods;
      const bridgeContext = yield* Layer.build(McpAppsBridge.layerWindow(viewWindow));

      const first = yield* Stream.runHead(Context.get(bridgeContext, McpAppsBridge).toolResults).pipe(Effect.forkScoped);

      yield* settled('the bridge posted ui/initialize', () => {
        return MutableRef.get(posted).includes('ui/initialize');
      });
      yield* sendFromHost(TOOL_RESULT);
      const heard = yield* Fiber.join(first);

      assert.deepStrictEqual(heard, Option.some(TOOL_RESULT.params));
    });
  });
});
