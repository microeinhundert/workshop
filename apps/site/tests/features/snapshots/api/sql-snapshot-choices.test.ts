import { assert, describe, it } from '@effect/vitest';
import { assertNone } from '@effect/vitest/utils';
import { Array, DateTime, Effect, Option } from 'effect';

import { SqlSnapshotChoices } from '#src/features/snapshots/api/sql-snapshot-choices.ts';
import { DEFAULT_SNAPSHOT_PREFERENCES, type SnapshotPreferences } from '#src/features/snapshots/model/snapshot-choices.ts';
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

        const listed = yield* owner.favorites;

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

        const [saved] = yield* owner.favorites;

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

    it.effect('go with an unfavorite, and stay each user their own', () => {
      return Effect.gen(function* () {
        const { other, owner } = yield* choices;
        yield* owner.favorite(ADA, FIRST);
        yield* other.favorite(ADA, FIRST);
        yield* owner.unfavorite(ADA.id);

        assert.strictEqual((yield* owner.favorites).length, 0);
        assert.strictEqual((yield* other.favorites).length, 1);
      });
    });
  });

  describe('Snapshot rejections', () => {
    it.effect('list a rejection once however often it is saved, and drop it on undo', () => {
      return Effect.gen(function* () {
        const { owner } = yield* choices;
        yield* owner.reject(ADA.id, FIRST);
        yield* owner.reject(ADA.id, SECOND);

        const rejected = yield* owner.rejections;

        yield* owner.undoRejection(ADA.id);
        yield* owner.undoRejection(ADA.id);

        const undone = yield* owner.rejections;

        assert.deepStrictEqual([rejected, undone], [[ADA.id], []]);
      });
    });
  });

  describe('Snapshot preferences', () => {
    it.effect('answer the filters own defaults until some are saved', () => {
      return Effect.gen(function* () {
        const { owner } = yield* choices;

        assert.strictEqual((yield* owner.preferences).licenceMode, 'commercial');
      });
    });

    it.effect('answer the last saved defaults', () => {
      return Effect.gen(function* () {
        const { owner } = yield* choices;

        yield* owner.savePreferences(NONCOMMERCIAL, FIRST);
        yield* owner.savePreferences(NONCOMMERCIAL, SECOND);

        const saved = yield* owner.preferences;

        assert.strictEqual(saved.licenceMode, 'noncommercial');
        assert.strictEqual(saved.camera, 'phone');
      });
    });
  });
});
