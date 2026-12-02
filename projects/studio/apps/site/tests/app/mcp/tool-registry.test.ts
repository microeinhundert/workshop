import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Order, Record } from 'effect';

import { StudioToolkit } from '#src/app/mcp/tool-registry.ts';
import { publishedTools } from '#tests/helpers/tool-contracts.ts';

describe('Tool registry', () => {
  it.effect('publishes exactly the tools of the registry, so a tool without a handler fails here', () => {
    return Effect.gen(function* () {
      const tools = yield* publishedTools;

      assert.deepStrictEqual(
        Array.sort(
          Array.map(tools, (tool) => {
            return tool.name;
          }),
          Order.String,
        ),
        Array.sort(Record.keys(StudioToolkit.tools), Order.String),
      );
    });
  });
});
