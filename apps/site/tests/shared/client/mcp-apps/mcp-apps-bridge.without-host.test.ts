import { assert, layer } from '@effect/vitest';
import { Effect, Stream } from 'effect';

import { McpAppsBridge } from '#src/shared/client/mcp-apps/mcp-apps-bridge.ts';

layer(McpAppsBridge.layerTest)('MCP Apps bridge without a host frame', (it) => {
  it.effect('sends no tool results and takes every link request without opening it', () => {
    return Effect.gen(function* () {
      const mcpAppsBridge = yield* McpAppsBridge;

      const heard = yield* Stream.runCollect(mcpAppsBridge.toolResults);
      yield* mcpAppsBridge.openLink('https://studio.example/a');

      assert.deepStrictEqual(heard, []);
    });
  });
});
