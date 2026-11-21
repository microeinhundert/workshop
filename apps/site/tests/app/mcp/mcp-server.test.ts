import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { McpSchema } from 'effect/ai';

import { decodeReplyResult } from '#tests/helpers/mcp-replies.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * JSON-RPC parameters of a call to a tool the Studio does not publish.
 */
const UNKNOWN_TOOL_CALL = {
  arguments: {},
  name: 'compose_unknown',
};

describe('MCP transport', () => {
  it.effect('exposes the tool list through JSON-RPC', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const reply = yield* fixture.mcp('tools/list');

      const { tools } = yield* decodeReplyResult(reply, McpSchema.ListToolsResult);
      assert.isNotEmpty(tools);
    });
  });

  it.effect('publishes no MCP resources', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const reply = yield* fixture.mcp('resources/list');

      const { resources } = yield* decodeReplyResult(reply, McpSchema.ListResourcesResult);
      assert.deepStrictEqual(resources, []);
    });
  });

  it.effect('rejects calls to a tool it does not publish', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const reply = yield* fixture.mcp('tools/call', UNKNOWN_TOOL_CALL);

      const error = yield* Effect.fromNullishOr(reply.error);
      assert.match(error.message, /not found/u);
    });
  });

  it.effect('does not make network requests for a tool it does not publish', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      yield* fixture.mcp('tools/call', UNKNOWN_TOOL_CALL);

      assert.lengthOf(fixture.requests(''), 0);
    });
  });
});
