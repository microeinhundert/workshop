import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, pipe, Record, String } from 'effect';

import { toolContract } from '#tests/helpers/tool-contracts.ts';

/**
 * The tools the Snapshot Finder adds to the Studio's.
 */
const SNAPSHOT_TOOLS = ['snapshot_search', 'snapshot_saved', 'snapshot_inspect', 'snapshot_preview', 'compose_attach_snapshot'];

/**
 * The published contracts of the snapshot tools, in the order of {@link SNAPSHOT_TOOLS}; a tool the Studio does not
 * publish fails the test.
 */
const publishedSnapshotTools = Effect.forEach(
  SNAPSHOT_TOOLS,
  (name) => {
    return Effect.flatMap(toolContract(name), Effect.fromOption);
  },
  {
    concurrency: 1,
  },
);

describe('Published contracts of the snapshot tools', () => {
  it.effect('publishes an object input schema and an object output schema for every tool', () => {
    return Effect.gen(function* () {
      const tools = yield* publishedSnapshotTools;

      assert.deepStrictEqual(
        Array.map(tools, (tool) => {
          return [tool.inputSchema.type, tool.outputSchema?.type];
        }),
        Array.map(tools, () => {
          return ['object', 'object'];
        }),
      );
    });
  });

  it.effect('hints which tool only reads, that none destroys and which reach the providers on the open web', () => {
    return Effect.gen(function* () {
      const tools = yield* publishedSnapshotTools;

      assert.deepStrictEqual(
        Array.map(tools, (tool) => {
          return [tool.name, tool.annotations?.readOnlyHint, tool.annotations?.destructiveHint, tool.annotations?.openWorldHint];
        }),
        [
          ['snapshot_search', true, false, true],
          ['snapshot_saved', true, false, false],
          ['snapshot_inspect', true, false, true],
          ['snapshot_preview', true, false, true],
          ['compose_attach_snapshot', false, false, true],
        ],
      );
    });
  });

  it.effect('says in every description that nothing is generated or charged and that a snapshot is never a verified camera original', () => {
    return Effect.gen(function* () {
      const tools = yield* publishedSnapshotTools;

      assert.deepStrictEqual(
        Array.map(tools, (tool) => {
          return [pipe(tool.description ?? '', String.includes('Nothing is generated or charged')), pipe(tool.description ?? '', String.includes('never a verified camera original'))];
        }),
        Array.map(tools, () => {
          return [true, true];
        }),
      );
    });
  });

  it.effect('tells the model to show candidates with snapshot_preview wherever it lists or judges snapshots', () => {
    return Effect.gen(function* () {
      const tools = yield* publishedSnapshotTools;

      const pointing = Array.filter(tools, (tool) => {
        return pipe(tool.description ?? '', String.includes('with snapshot_preview'));
      });

      assert.deepStrictEqual(
        Array.map(pointing, (tool) => {
          return tool.name;
        }),
        ['snapshot_search', 'snapshot_saved', 'snapshot_inspect'],
      );
    });
  });

  it.effect('offers no licence mode parameter on any tool', () => {
    return Effect.gen(function* () {
      const tools = yield* publishedSnapshotTools;

      const offered = Array.flatMap(tools, (tool) => {
        return Record.keys(tool.inputSchema.properties ?? {});
      });

      assert.notInclude(offered, 'licenceMode');
    });
  });
});
