import { NodeHttpServer, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Layer, Struct } from 'effect';

import { EMPTY_RECORDS, MATCHED_RECORDS, runStudioDb } from '#tests/helpers/studio-db-command.ts';

/**
 * The operator request sent while the CLI only lists candidate records.
 */
const DRY_RUN = '/admin/delete-r2-records?mode=dry-run';

/**
 * The operator request sent after the CLI accepts the explicitly approved total.
 */
const DELETE = '/admin/delete-r2-records?mode=delete';

layer(Layer.mergeAll(NodeServices.layer, NodeHttpServer.layerTest), {
  buildPerTest: true,
})('Studio database CLI', (it) => {
  it.effect('lists candidate records when no deletion flag is supplied', () => {
    return Effect.gen(function* () {
      const result = yield* runStudioDb([]);

      assert.strictEqual(result.exitCode, 0, result.output);
      assert.deepStrictEqual(result.requests, [DRY_RUN], result.output);
      assert.include(result.output, 'matched total: 2');
    });
  });

  it.effect.each([
    {
      args: ['--delete'],
      reason: 'approval is missing',
    },
    {
      args: ['--delete', '--expected-total', '3'],
      reason: 'the approved total differs',
    },
  ])('refuses deletion when $reason', ({ args }) => {
    return Effect.gen(function* () {
      const result = yield* runStudioDb(args);

      assert.strictEqual(result.exitCode, 1);
      assert.deepStrictEqual(result.requests, [DRY_RUN], result.output);
    });
  });

  it.effect('deletes the approved total and checks that no candidate records remain', () => {
    return Effect.gen(function* () {
      const result = yield* runStudioDb(
        ['--delete', '--expected-total', '2'],
        [
          MATCHED_RECORDS,
          Struct.assign(MATCHED_RECORDS, {
            isDeleted: true,
          }),
          EMPTY_RECORDS,
        ],
      );

      assert.strictEqual(result.exitCode, 0, result.output);
      assert.deepStrictEqual(result.requests, [DRY_RUN, DELETE, DRY_RUN]);
      assert.include(result.output, 'deleted total: 2');
      assert.include(result.output, 'remaining total: 0');
    });
  });
});
