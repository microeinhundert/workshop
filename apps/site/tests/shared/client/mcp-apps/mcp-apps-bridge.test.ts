// @vitest-environment happy-dom

import { assert, describe, layer } from '@effect/vitest';
import { Effect, Fiber, Option, Stream } from 'effect';

import { McpAppsBridge } from '#src/shared/client/mcp-apps/mcp-apps-bridge.ts';
import { sendFromHost } from '#tests/helpers/sent-from-host.ts';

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
  layer(McpAppsBridge.layerWindow(globalThis))('over the window', (it) => {
    it.effect('gives the tool results the host sends the window', () => {
      return Effect.gen(function* () {
        const mcpAppsBridge = yield* McpAppsBridge;
        const first = yield* Stream.runHead(mcpAppsBridge.toolResults).pipe(Effect.forkScoped);

        yield* Effect.yieldNow;
        yield* sendFromHost(TOOL_RESULT);
        const heard = yield* Fiber.join(first);

        assert.deepStrictEqual(heard, Option.some(TOOL_RESULT.params));
      });
    });
  });
});
