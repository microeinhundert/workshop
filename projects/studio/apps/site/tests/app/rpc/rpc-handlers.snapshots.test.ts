import { assert, layer } from '@effect/vitest';
import { SnapshotCursorSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-cursor.ts';
import { ProviderRateLimited, ProviderUnavailable, SnapshotProviderError } from '@microeinhundert/studio-image-search/shared/model/snapshot-failures.ts';
import { DEFAULT_SNAPSHOT_FILTERS } from '@microeinhundert/studio-image-search/shared/model/snapshot-filters.ts';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { answerAlways, recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Effect, Option } from 'effect';
import { RpcTest } from 'effect/rpc';

import { StudioRpcs } from '#src/shared/model/rpc/studio-rpcs.ts';
import { ApplicationFixture } from '#tests/helpers/application-fixture.ts';
import { handlersLayer } from '#tests/helpers/rpc-handlers-layer.ts';
import { commonsSnapshotDetail, commonsSnapshotTakenOn, onSnapshotTestDay } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * A search under the default filters.
 */
const UNFILTERED = {
  filters: DEFAULT_SNAPSHOT_FILTERS,
};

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

  it.effect('answers with the detail of one snapshot, which the grid never loads', () => {
    return Effect.gen(function* () {
      const { ports } = yield* ApplicationFixture;

      answerAlways(ports.snapshotDetail, () => {
        return Effect.succeed(commonsSnapshotDetail(7));
      });

      const client = yield* RpcTest.makeClient(StudioRpcs);

      const detail = yield* client.SnapshotDetail({
        id: SnapshotIdSchema.make('commons:7'),
      });

      assert.deepStrictEqual(detail, commonsSnapshotDetail(7));
    });
  });

  it.effect('fails not found for a photograph the provider does not hold', () => {
    return Effect.gen(function* () {
      const client = yield* RpcTest.makeClient(StudioRpcs);

      const failure = yield* client
        .SnapshotDetail({
          id: SnapshotIdSchema.make('commons:404'),
        })
        .pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'NotFoundError');
    });
  });

  it.effect('fails naming the provider when it cannot answer the detail', () => {
    return Effect.gen(function* () {
      const { ports } = yield* ApplicationFixture;

      answerAlways(ports.snapshotDetail, () => {
        return Effect.fail(
          SnapshotProviderError.make({
            message: 'Wikimedia Commons could not be reached',
            provider: 'commons',
            reason: ProviderUnavailable.make(),
          }),
        );
      });

      const client = yield* RpcTest.makeClient(StudioRpcs);

      const failure = yield* client
        .SnapshotDetail({
          id: SnapshotIdSchema.make('commons:7'),
        })
        .pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'SnapshotSearchError');
    });
  });

  it.effect('does not ask a provider again, in a later search, until the wait it asked for ends', () => {
    return Effect.gen(function* () {
      yield* onSnapshotTestDay;
      const { ports } = yield* ApplicationFixture;

      answerAlways(ports.snapshotSearch, () => {
        return Effect.fail(
          SnapshotProviderError.make({
            message: 'Wikimedia Commons asked to slow down; try again shortly',
            provider: 'commons',
            reason: ProviderRateLimited.make({
              retryAfter: 60,
            }),
          }),
        );
      });

      const client = yield* RpcTest.makeClient(StudioRpcs);

      yield* client.SearchSnapshots(UNFILTERED).pipe(Effect.flip);
      const failure = yield* client.SearchSnapshots(UNFILTERED).pipe(Effect.flip);

      assert.deepStrictEqual([recordedCalls(ports.snapshotSearch).length, failure._tag], [1, 'SnapshotSearchError']);
    });
  });
});
