import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { workspaceRoot } from '@microeinhundert/workspaces';
import { Effect } from 'effect';

import { CheckIdSchema } from '#src/features/check/model/check.ts';
import { runConfig } from '#src/features/testing/lib/check-runs.ts';

layer(NodeServices.layer)('the agent configurations', (it) => {
  it.effect('declare the same MCP servers with the same addresses, commands and arguments for Claude Code and Codex', () => {
    return Effect.gen(function* () {
      const root = yield* workspaceRoot(import.meta.dirname);

      const run = yield* runConfig(root, {
        checks: ['mcp-parity'],
      });

      assert.deepStrictEqual(run.ran, [CheckIdSchema.make('mcp-parity')]);
      assert.deepStrictEqual(run.newViolations, []);
      assert.deepStrictEqual(run.staleEntries, []);
    });
  });
});
