import { assert, layer } from '@effect/vitest';
import { SnapshotCursorSchema } from '@studio/image-search/shared/model/snapshot-cursor.ts';
import { DEFAULT_SNAPSHOT_FILTERS } from '@studio/image-search/shared/model/snapshot-filters.ts';
import { answerAlways } from '@studio/test-kit/shared/lib/scripted-operation.ts';
import { Array, Effect, Option } from 'effect';
import { RpcTest } from 'effect/rpc';

import { StudioRpcs } from '#src/shared/model/rpc/studio-rpcs.ts';
import { ApplicationFixture } from '#tests/helpers/application-fixture.ts';
import { handlersLayer } from '#tests/helpers/rpc-handlers-layer.ts';
import { commonsSnapshotTakenOn, onSnapshotTestDay } from '#tests/helpers/snapshot-fixtures.ts';

layer(handlersLayer, {
  buildPerTest: true,
})('Studio RPC handlers for the Snapshot Finder', (it) => {
  it.effect('answers with the snapshots captured inside the five-year window', () => {
    return Effect.gen(function* () {
      yield* onSnapshotTestDay;
      const { ports } = yield* ApplicationFixture;

      answerAlways(ports.snapshotSearch, () => {
        return Effect.succeed({
          candidates: [commonsSnapshotTakenOn(1, '2021-11-27'), commonsSnapshotTakenOn(2, '2021-11-28')],
          continuation: Option.none(),
        });
      });

      const client = yield* RpcTest.makeClient(StudioRpcs);

      const page = yield* client.SearchSnapshots({
        filters: DEFAULT_SNAPSHOT_FILTERS,
      });

      assert.deepStrictEqual(
        Array.map(page.snapshots, (snapshot) => {
          return snapshot.id;
        }),
        ['commons:2'],
      );
    });
  });

  it.effect('refuses a cursor the Snapshot Finder did not issue as invalid input', () => {
    return Effect.gen(function* () {
      const client = yield* RpcTest.makeClient(StudioRpcs);

      const failure = yield* client
        .SearchSnapshots({
          cursor: SnapshotCursorSchema.make('forged'),
          filters: DEFAULT_SNAPSHOT_FILTERS,
        })
        .pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'ValidationError');
    });
  });
});
