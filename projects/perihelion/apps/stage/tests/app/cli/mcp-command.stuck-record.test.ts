import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { printedBy } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Path, String } from 'effect';

import { StageProject } from '#src/shared/api/stage-project.ts';
import { type EngineWrites, runStage } from '#tests/helpers/stage-runs.ts';
import { withStuck } from '#tests/helpers/stuck-output.ts';

/**
 * Runs an effect in a stand-in project that holds the record of an earlier call, which cannot be removed.
 */
const withStuckRecord: EngineWrites = Effect.fnUntraced(function* (effect) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { mcpRecord } = yield* StageProject;

  yield* fileSystem.makeDirectory(mcpRecord, {
    recursive: true,
  });
  yield* fileSystem.writeFileString(path.join(mcpRecord, 'mcp.json'), '{"pass":true,"call":{"tool":"call_tool","is_error":false,"content":["an earlier answer"]}}');

  return yield* withStuck('Saved/Mcp')(effect);
});

layer(NodeServices.layer)('MCP command, where the record of an earlier call is stuck', (it) => {
  it.effect('mcp fails with the reason before it calls the tool, and does not print the earlier answer as this one', () => {
    return Effect.gen(function* () {
      const { logLines, value } = yield* printedBy(runStage(['mcp', '--call', 'call_tool'], withStuckRecord));
      const failure = yield* Effect.flip(Effect.fromResult(value.result));

      assert.include(failure.message, `PermissionDenied: FileSystem.remove (${value.project}/Saved/Mcp): it is locked`);
      assert.deepStrictEqual(logLines, []);
      assert.deepStrictEqual(Array.filter(value.lines, String.includes(' live ')), []);
    });
  });
});
