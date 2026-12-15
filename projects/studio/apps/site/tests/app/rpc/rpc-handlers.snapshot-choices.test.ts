import { assert, layer } from '@effect/vitest';
import { Array, DateTime, Duration, Effect } from 'effect';
import { RpcTest } from 'effect/rpc';
import { TestClock } from 'effect/testing';

import { DEFAULT_SNAPSHOT_PREFERENCES, MAX_FAVORITES, type SnapshotPreferences } from '#src/features/snapshots/model/snapshot-choices.ts';
import { StudioRpcs } from '#src/shared/model/rpc/studio-rpcs.ts';
import { handlersLayer } from '#tests/helpers/rpc-handlers-layer.ts';
import { commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * The snapshot the tests save.
 */
const ADA = commonsSnapshotTakenOn(1, '2026-05-01');

/**
 * The time of a press, and of a later one.
 */
const FIRST = DateTime.makeUnsafe('2026-01-02T00:00:00.000Z');

/**
 * The time of the later press.
 */
const SECOND = DateTime.makeUnsafe('2026-01-03T00:00:00.000Z');

/**
 * Search defaults that are noncommercial and phone-only.
 */
const NONCOMMERCIAL: SnapshotPreferences = {
  ...DEFAULT_SNAPSHOT_PREFERENCES,
  camera: 'phone',
  licenceMode: 'noncommercial',
};

layer(handlersLayer, {
  buildPerTest: true,
})('Studio RPC handlers for snapshot choices', (it) => {
  it.effect('lists a favorite with its attribution record and keeps its rating and notes', () => {
    return Effect.gen(function* () {
      const client = yield* RpcTest.makeClient(StudioRpcs);

      yield* client.FavoriteSnapshot({
        snapshot: ADA,
      });

      yield* client.AssessSnapshot({
        id: ADA.id,
        notes: 'Quiet street',
        rating: 5,
      });

      const { favorites } = yield* client.ListSnapshotFavorites();

      assert.deepStrictEqual(
        Array.map(favorites, (favorite) => {
          return [favorite.snapshot.id, favorite.snapshot.creator, favorite.rating, favorite.notes];
        }),
        [[ADA.id, 'Ada Example', 5, 'Quiet street']],
      );
    });
  });

  it.effect('refuses to rate a snapshot that is no favorite', () => {
    return Effect.gen(function* () {
      const client = yield* RpcTest.makeClient(StudioRpcs);

      const failure = yield* client
        .AssessSnapshot({
          id: ADA.id,
          notes: '',
          rating: 2,
        })
        .pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'NotFoundError');
    });
  });

  it.effect('refuses a new favorite once the person keeps the most there may be, and still refreshes a saved one', () => {
    return Effect.gen(function* () {
      const client = yield* RpcTest.makeClient(StudioRpcs);

      yield* Effect.forEach(
        Array.range(1, MAX_FAVORITES),
        (pageId) => {
          return client.FavoriteSnapshot({
            snapshot: commonsSnapshotTakenOn(pageId, '2026-05-01'),
          });
        },
        {
          concurrency: 1,
        },
      );

      const refused = yield* client
        .FavoriteSnapshot({
          snapshot: commonsSnapshotTakenOn(MAX_FAVORITES + 1, '2026-05-01'),
        })
        .pipe(Effect.flip);

      const refreshed = yield* client.FavoriteSnapshot({
        snapshot: ADA,
      });

      assert.deepStrictEqual([refused._tag, refused.message, refreshed.id], ['ValidationError', `You can keep at most ${MAX_FAVORITES} favorites: take one back to save another`, ADA.id]);
    });
  });

  it.effect('removes a favorite on unfavorite', () => {
    return Effect.gen(function* () {
      const client = yield* RpcTest.makeClient(StudioRpcs);

      yield* client.FavoriteSnapshot({
        snapshot: ADA,
      });

      yield* client.UnfavoriteSnapshot({
        id: ADA.id,
      });

      assert.lengthOf((yield* client.ListSnapshotFavorites()).favorites, 0);
    });
  });

  it.effect('lists a rejection until a later press takes it back', () => {
    return Effect.gen(function* () {
      const client = yield* RpcTest.makeClient(StudioRpcs);
      yield* TestClock.setTime(DateTime.toEpochMillis(SECOND));

      yield* client.SetSnapshotRejection({
        chosenAt: FIRST,
        id: ADA.id,
        isRejected: true,
      });

      const rejected = yield* client.ListSnapshotRejections();

      yield* client.SetSnapshotRejection({
        chosenAt: SECOND,
        id: ADA.id,
        isRejected: false,
      });

      const undone = yield* client.ListSnapshotRejections();

      assert.deepStrictEqual([rejected.ids, undone.ids], [[ADA.id], []]);
    });
  });

  it.effect('takes a press stamped ahead of its own clock as pressed now, so a later press still wins', () => {
    return Effect.gen(function* () {
      const client = yield* RpcTest.makeClient(StudioRpcs);
      yield* TestClock.setTime(DateTime.toEpochMillis(FIRST));

      yield* client.SetSnapshotRejection({
        chosenAt: SECOND,
        id: ADA.id,
        isRejected: true,
      });

      yield* TestClock.adjust(Duration.minutes(2));

      const undone = yield* client.SetSnapshotRejection({
        chosenAt: DateTime.add(FIRST, {
          minutes: 1,
        }),
        id: ADA.id,
        isRejected: false,
      });

      const listed = yield* client.ListSnapshotRejections();

      assert.deepStrictEqual([undone.isRejected, listed.ids], [false, []]);
    });
  });

  it.effect('keeps the order of two presses stamped a second apart, both ahead of the server', () => {
    return Effect.gen(function* () {
      const client = yield* RpcTest.makeClient(StudioRpcs);
      yield* TestClock.setTime(DateTime.toEpochMillis(FIRST));

      yield* client.SetSnapshotRejection({
        chosenAt: DateTime.add(FIRST, {
          seconds: 1,
        }),
        id: ADA.id,
        isRejected: true,
      });

      const undone = yield* client.SetSnapshotRejection({
        chosenAt: DateTime.add(FIRST, {
          seconds: 2,
        }),
        id: ADA.id,
        isRejected: false,
      });

      const listed = yield* client.ListSnapshotRejections();

      assert.deepStrictEqual([undone.isRejected, listed.ids], [false, []]);
    });
  });

  it.effect('keeps the stamp of a press stamped exactly five minutes ahead of its own clock, so an undo stamped before it loses', () => {
    return Effect.gen(function* () {
      const client = yield* RpcTest.makeClient(StudioRpcs);
      yield* TestClock.setTime(DateTime.toEpochMillis(FIRST));

      yield* client.SetSnapshotRejection({
        chosenAt: DateTime.add(FIRST, {
          minutes: 5,
        }),
        id: ADA.id,
        isRejected: true,
      });

      yield* TestClock.adjust(Duration.seconds(1));

      const undone = yield* client.SetSnapshotRejection({
        chosenAt: DateTime.add(FIRST, {
          minutes: 4,
          seconds: 59,
        }),
        id: ADA.id,
        isRejected: false,
      });

      assert.isTrue(undone.isRejected);
    });
  });

  it.effect('takes a press stamped a millisecond past five minutes ahead of its own clock as pressed now, so an undo stamped before it wins', () => {
    return Effect.gen(function* () {
      const client = yield* RpcTest.makeClient(StudioRpcs);
      yield* TestClock.setTime(DateTime.toEpochMillis(FIRST));

      yield* client.SetSnapshotRejection({
        chosenAt: DateTime.add(FIRST, {
          milliseconds: 1,
          minutes: 5,
        }),
        id: ADA.id,
        isRejected: true,
      });

      const undone = yield* client.SetSnapshotRejection({
        chosenAt: DateTime.add(FIRST, {
          minutes: 4,
          seconds: 59,
        }),
        id: ADA.id,
        isRejected: false,
      });

      assert.isFalse(undone.isRejected);
    });
  });

  it.effect('answers the state an earlier press found, not the one it asked for', () => {
    return Effect.gen(function* () {
      const client = yield* RpcTest.makeClient(StudioRpcs);
      yield* TestClock.setTime(DateTime.toEpochMillis(SECOND));

      yield* client.SetSnapshotRejection({
        chosenAt: SECOND,
        id: ADA.id,
        isRejected: false,
      });

      const late = yield* client.SetSnapshotRejection({
        chosenAt: FIRST,
        id: ADA.id,
        isRejected: true,
      });

      assert.isFalse(late.isRejected);
    });
  });

  it.effect('answers the saved search defaults, the licence mode included', () => {
    return Effect.gen(function* () {
      const client = yield* RpcTest.makeClient(StudioRpcs);
      const before = yield* client.SnapshotPreferences();

      yield* client.SaveSnapshotPreferences(NONCOMMERCIAL);

      const after = yield* client.SnapshotPreferences();

      assert.deepStrictEqual([before.licenceMode, after.licenceMode, after.camera], ['commercial', 'noncommercial', 'phone']);
    });
  });
});
