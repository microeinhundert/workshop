import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { McpSchema } from 'effect/ai';
import { expect } from 'vite-plus/test';

import { decodeReplyResult } from '#tests/helpers/mcp-replies.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

describe('MCP transport', () => {
  it.effect('exposes the tool list through JSON-RPC', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const reply = yield* fixture.mcp('tools/list');
      const { tools } = yield* decodeReplyResult(reply, McpSchema.ListToolsResult);
      expect(tools.length).toBeGreaterThan(0);
    });
  });

  it.effect('publishes no MCP resources', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const reply = yield* fixture.mcp('resources/list');
      const { resources } = yield* decodeReplyResult(reply, McpSchema.ListResourcesResult);
      expect(resources).toStrictEqual([]);
    });
  });

  it.effect('rejects calls to a tool it does not publish', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.mcp('tools/call', { arguments: {}, name: 'compose_unknown' });
      expect(response.error?.message).toMatch(/not found/u);
    });
  });

  it.effect('does not make network requests for a tool it does not publish', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.mcp('tools/call', { arguments: {}, name: 'compose_unknown' });
      expect(fixture.fetch).not.toHaveBeenCalled();
    });
  });
});
