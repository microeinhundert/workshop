import { assert, describe, it } from '@effect/vitest';
import { assertNone } from '@effect/vitest/utils';
import { Array, DateTime, Effect, Option } from 'effect';

import { SqlSnapshotChoices } from '#src/features/snapshots/api/sql-snapshot-choices.ts';
import { DEFAULT_SNAPSHOT_PREFERENCES, MAX_FAVORITES, type SnapshotPreferences } from '#src/features/snapshots/model/snapshot-choices.ts';
import { UserIdSchema } from '#src/shared/model/identifiers.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';
import { commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * When the tests save first.
 */
const FIRST = DateTime.makeUnsafe('2026-01-02T00:00:00.000Z');

/**
 * When the tests save second.
 */
const SECOND = DateTime.makeUnsafe('2026-01-03T00:00:00.000Z');

/**
 * The first snapshot of the examples.
 */
const ADA = commonsSnapshotTakenOn(1, '2026-05-01');

/**
 * The second snapshot of the examples.
 */
const BEN = commonsSnapshotTakenOn(2, '2026-05-02');

/**
 * Search defaults that are noncommercial and phone-only.
 */
const NONCOMMERCIAL: SnapshotPreferences = {
  ...DEFAULT_SNAPSHOT_PREFERENCES,
  camera: 'phone',
  licenceMode: 'noncommercial',
};

/**
 * A press on Ada's snapshot at a time, to reject it or to take its rejection back.
 */
const rejection = (chosenAt: DateTime.Utc, isRejected: boolean) => {
  return {
    chosenAt,
    id: ADA.id,
    isRejected,
  };
};

/**
 * The owner's snapshot choices, and another user's on the same fresh migrated database.
 */
const choices = Effect.map(migratedDatabase, (database) => {
  return {
    other: new SqlSnapshotChoices(userRecords(database, UserIdSchema.make('bob'))),
    owner: new SqlSnapshotChoices(userRecords(database, OWNER)),
  };
});

describe('SQL snapshot choices', () => {
  describe('Snapshot favorites', () => {
    it.effect('list newest first with their attribution record and the time their licence was checked', () => {
      return Effect.gen(function* () {
        const { owner } = yield* choices;
        yield* owner.favorite(ADA, FIRST);
        yield* owner.favorite(BEN, SECOND);

        const listed = yield* owner.listFavorites;

        assert.deepStrictEqual(
          Array.map(listed, (favorite) => {
            return favorite.snapshot.id;
          }),
          [BEN.id, ADA.id],
        );
        assert.strictEqual(DateTime.toEpochMillis(listed[1]?.licenceCheckedAt ?? SECOND), DateTime.toEpochMillis(FIRST));
        assert.strictEqual(listed[1]?.snapshot.creator, 'Ada Example');
      });
    });

    it.effect('keep at most MAX_FAVORITES: a new one is refused past it, a saved one still refreshes', () => {
      return Effect.gen(function* () {
        const { owner } = yield* choices;

        yield* Effect.forEach(
          Array.range(1, MAX_FAVORITES),
          (pageId) => {
            return owner.favorite(commonsSnapshotTakenOn(pageId, '2026-05-01'), FIRST);
          },
          {
            concurrency: 1,
          },
        );

        const refused = yield* owner.favorite(commonsSnapshotTakenOn(MAX_FAVORITES + 1, '2026-05-01'), SECOND);
        const refreshed = yield* owner.favorite(commonsSnapshotTakenOn(1, '2026-05-01'), SECOND);
        const newest = yield* owner.newestFavorites(1);

        assert.deepStrictEqual([refused, refreshed, newest.count], [false, true, MAX_FAVORITES]);
      });
    });

    it.effect('read only the newest up to the limit asked for, with how many the user has in all, whatever others saved', () => {
      return Effect.gen(function* () {
        const { other, owner } = yield* choices;
        yield* other.favorite(commonsSnapshotTakenOn(3, '2026-05-03'), FIRST);
        yield* other.favorite(commonsSnapshotTakenOn(4, '2026-05-04'), SECOND);
        yield* other.favorite(commonsSnapshotTakenOn(5, '2026-05-05'), SECOND);
        yield* owner.favorite(ADA, FIRST);
        yield* owner.favorite(BEN, SECOND);

        const newest = yield* owner.newestFavorites(1);

        assert.deepStrictEqual(
          [
            newest.count,
            Array.map(newest.favorites, (favorite) => {
              return favorite.snapshot.id;
            }),
          ],
          [2, [BEN.id]],
        );
      });
    });

    it.effect('count none for a user who saved none', () => {
      return Effect.gen(function* () {
        const { owner } = yield* choices;

        const newest = yield* owner.newestFavorites(5);

        assert.deepStrictEqual([newest.count, newest.favorites], [0, []]);
      });
    });

    it.effect('keep their first save time, rating and notes when saved again, and refresh their licence check', () => {
      return Effect.gen(function* () {
        const { owner } = yield* choices;
        yield* owner.favorite(ADA, FIRST);
        yield* owner.assess({
          id: ADA.id,
          notes: 'Wide pavement',
          rating: 4,
        });
        yield* owner.favorite(ADA, SECOND);

        const [saved] = yield* owner.listFavorites;

        assert.strictEqual(saved?.rating, 4);
        assert.strictEqual(saved?.notes, 'Wide pavement');
        assert.strictEqual(DateTime.toEpochMillis(saved?.savedAt ?? SECOND), DateTime.toEpochMillis(FIRST));
        assert.strictEqual(DateTime.toEpochMillis(saved?.licenceCheckedAt ?? FIRST), DateTime.toEpochMillis(SECOND));
      });
    });

    it.effect('save a rating and notes, and clear the rating when it is left out', () => {
      return Effect.gen(function* () {
        const { owner } = yield* choices;
        yield* owner.favorite(ADA, FIRST);

        const rated = yield* owner.assess({
          id: ADA.id,
          notes: 'Good light',
          rating: 5,
        });

        const cleared = yield* owner.assess({
          id: ADA.id,
          notes: 'Good light',
        });

        assert.strictEqual(Option.getOrUndefined(rated)?.rating, 5);
        assert.strictEqual(Option.getOrUndefined(cleared)?.rating, undefined);
      });
    });

    it.effect('take no rating for a snapshot that is no favorite', () => {
      return Effect.gen(function* () {
        const { owner } = yield* choices;

        const assessed = yield* owner.assess({
          id: ADA.id,
          notes: '',
          rating: 3,
        });

        assertNone(assessed);
      });
    });

    it.effect('take no rating from another user for a favorite they do not hold', () => {
      return Effect.gen(function* () {
        const { other, owner } = yield* choices;
        yield* owner.favorite(ADA, FIRST);

        const assessed = yield* other.assess({
          id: ADA.id,
          notes: 'Not mine',
          rating: 1,
        });

        const [mine] = yield* owner.listFavorites;

        assertNone(assessed);
        assert.strictEqual(mine?.notes, '');
      });
    });

    it.effect('go with an unfavorite, and stay each user their own', () => {
      return Effect.gen(function* () {
        const { other, owner } = yield* choices;
        yield* owner.favorite(ADA, FIRST);
        yield* other.favorite(ADA, FIRST);
        yield* owner.unfavorite(ADA.id);

        assert.strictEqual((yield* owner.listFavorites).length, 0);
        assert.strictEqual((yield* other.listFavorites).length, 1);
      });
    });
  });

  describe('Snapshot rejections', () => {
    it.effect('list a rejection once however often it is saved, and drop it on undo', () => {
      return Effect.gen(function* () {
        const { owner } = yield* choices;
        yield* owner.setRejection(rejection(FIRST, true));
        yield* owner.setRejection(rejection(FIRST, true));

        const rejected = yield* owner.listRejections;

        yield* owner.setRejection(rejection(SECOND, false));
        yield* owner.setRejection(rejection(SECOND, false));

        const undone = yield* owner.listRejections;

        assert.deepStrictEqual([rejected, undone], [[ADA.id], []]);
      });
    });

    it.effect('leave the snapshot not rejected when the undo is saved before the rejection', () => {
      return Effect.gen(function* () {
        const { owner } = yield* choices;
        yield* owner.setRejection(rejection(SECOND, false));
        yield* owner.setRejection(rejection(FIRST, true));

        const rejected = yield* owner.listRejections;

        assert.deepStrictEqual(rejected, []);
      });
    });

    it.effect('leave the snapshot rejected when the rejection is saved after an undo of an earlier press', () => {
      return Effect.gen(function* () {
        const { owner } = yield* choices;
        yield* owner.setRejection(rejection(FIRST, false));
        yield* owner.setRejection(rejection(SECOND, true));

        const rejected = yield* owner.listRejections;

        assert.deepStrictEqual(rejected, [ADA.id]);
      });
    });

    it.effect('stay each user their own for a rejection and its undo', () => {
      return Effect.gen(function* () {
        const { other, owner } = yield* choices;
        yield* owner.setRejection(rejection(FIRST, true));
        yield* other.setRejection(rejection(SECOND, false));

        assert.deepStrictEqual([yield* owner.listRejections, yield* other.listRejections], [[ADA.id], []]);
      });
    });
  });

  describe('Snapshot preferences', () => {
    it.effect('answer the filters own defaults until some are saved', () => {
      return Effect.gen(function* () {
        const { owner } = yield* choices;

        assert.strictEqual((yield* owner.readPreferences).licenceMode, 'commercial');
      });
    });

    it.effect('answer the last saved defaults', () => {
      return Effect.gen(function* () {
        const { owner } = yield* choices;

        yield* owner.savePreferences(NONCOMMERCIAL, FIRST);
        yield* owner.savePreferences(NONCOMMERCIAL, SECOND);

        const saved = yield* owner.readPreferences;

        assert.strictEqual(saved.licenceMode, 'noncommercial');
        assert.strictEqual(saved.camera, 'phone');
      });
    });

    it.effect('stay each user their own', () => {
      return Effect.gen(function* () {
        const { other, owner } = yield* choices;
        yield* owner.savePreferences(NONCOMMERCIAL, FIRST);

        const theirs = yield* other.readPreferences;

        assert.strictEqual(theirs.licenceMode, 'commercial');
      });
    });
  });
});
