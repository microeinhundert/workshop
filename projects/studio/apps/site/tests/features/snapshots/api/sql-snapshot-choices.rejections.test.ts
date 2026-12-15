import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array, DateTime, Effect, Option } from 'effect';

import { MAX_REJECTIONS } from '#src/features/snapshots/model/snapshot-choices.ts';
import { choices } from '#tests/helpers/snapshot-choice-repositories.ts';
import { commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * When the tests save first.
 */
const FIRST = DateTime.makeUnsafe('2026-01-02T00:00:00.000Z');

/**
 * When the tests save second.
 */
const SECOND = DateTime.makeUnsafe('2026-01-03T00:00:00.000Z');

/**
 * An hour after the second save, within the day an undo saved then is kept.
 */
const SECOND_HOUR = DateTime.makeUnsafe('2026-01-03T01:00:00.000Z');

/**
 * More than a day after the second save, by when an undo saved then is forgotten.
 */
const DAYS_LATER = DateTime.makeUnsafe('2026-01-05T00:00:00.000Z');

/**
 * The first snapshot of the examples.
 */
const ADA = commonsSnapshotTakenOn(1, '2026-05-01');

/**
 * The second snapshot of the examples.
 */
const BEN = commonsSnapshotTakenOn(2, '2026-05-02');

/**
 * A press on a snapshot at a time, Ada's unless another is named, to reject it or to take its rejection back.
 */
const rejection = (chosenAt: DateTime.Utc, isRejected: boolean, id = ADA.id) => {
  return {
    chosenAt,
    id,
    isRejected,
  };
};

describe('SQL snapshot rejections', () => {
  it.effect('list a rejection once however often it is saved, and drop it on undo', () => {
    return Effect.gen(function* () {
      const { owner } = yield* choices;
      yield* owner.setRejection(rejection(FIRST, true), FIRST);
      yield* owner.setRejection(rejection(FIRST, true), FIRST);

      const rejected = yield* owner.listRejections;

      yield* owner.setRejection(rejection(SECOND, false), SECOND);
      yield* owner.setRejection(rejection(SECOND, false), SECOND);

      const undone = yield* owner.listRejections;

      assert.deepStrictEqual([rejected, undone], [[ADA.id], []]);
    });
  });

  it.effect('leave the snapshot not rejected when the undo is saved before the rejection', () => {
    return Effect.gen(function* () {
      const { owner } = yield* choices;
      yield* owner.setRejection(rejection(SECOND, false), SECOND);
      yield* owner.setRejection(rejection(FIRST, true), FIRST);

      const rejected = yield* owner.listRejections;

      assert.deepStrictEqual(rejected, []);
    });
  });

  it.effect('leave the snapshot rejected when the rejection is saved after an undo of an earlier press', () => {
    return Effect.gen(function* () {
      const { owner } = yield* choices;
      yield* owner.setRejection(rejection(FIRST, false), FIRST);
      yield* owner.setRejection(rejection(SECOND, true), SECOND);

      const rejected = yield* owner.listRejections;

      assert.deepStrictEqual(rejected, [ADA.id]);
    });
  });

  it.effect('answer the state the later press left when an earlier press is saved after it', () => {
    return Effect.gen(function* () {
      const { owner } = yield* choices;

      const undone = yield* owner.setRejection(rejection(SECOND, false), SECOND);
      const late = yield* owner.setRejection(rejection(FIRST, true), SECOND);

      assert.deepStrictEqual([undone, late], [Option.some(false), Option.some(false)]);
    });
  });

  it.effect('keep at most MAX_REJECTIONS: a new one is refused past it, a kept one still changes', () => {
    return Effect.gen(function* () {
      const { owner } = yield* choices;

      yield* Effect.forEach(
        Array.range(1, MAX_REJECTIONS),
        (pageId) => {
          return owner.setRejection(rejection(FIRST, true, commonsSnapshotTakenOn(pageId, '2026-05-01').id), FIRST);
        },
        {
          concurrency: 1,
        },
      );

      const refused = yield* owner.setRejection(rejection(SECOND, true, commonsSnapshotTakenOn(MAX_REJECTIONS + 1, '2026-05-01').id), SECOND);
      const undone = yield* owner.setRejection(rejection(SECOND, false), SECOND);
      const listed = yield* owner.listRejections;

      assertNone(refused);
      assertSome(undone, false);
      assert.lengthOf(listed, MAX_REJECTIONS - 1);
    });
  });

  it.effect('accept a later rejection of a snapshot that is already rejected at the most rejections', () => {
    return Effect.gen(function* () {
      const { owner } = yield* choices;

      yield* Effect.forEach(
        Array.range(1, MAX_REJECTIONS),
        (pageId) => {
          return owner.setRejection(rejection(FIRST, true, commonsSnapshotTakenOn(pageId, '2026-05-01').id), FIRST);
        },
        {
          concurrency: 1,
        },
      );

      const again = yield* owner.setRejection(rejection(SECOND, true), SECOND);
      const listed = yield* owner.listRejections;

      assertSome(again, true);
      assert.lengthOf(listed, MAX_REJECTIONS);
    });
  });

  it.effect('count only the rejected snapshots toward the most: a new one is kept once another was taken back', () => {
    return Effect.gen(function* () {
      const { owner } = yield* choices;

      yield* Effect.forEach(
        Array.range(1, MAX_REJECTIONS),
        (pageId) => {
          return owner.setRejection(rejection(FIRST, true, commonsSnapshotTakenOn(pageId, '2026-05-01').id), FIRST);
        },
        {
          concurrency: 1,
        },
      );

      yield* owner.setRejection(rejection(SECOND, false, commonsSnapshotTakenOn(1, '2026-05-01').id), SECOND);

      const fresh = yield* owner.setRejection(rejection(SECOND, true, commonsSnapshotTakenOn(MAX_REJECTIONS + 1, '2026-05-01').id), SECOND);
      const rejectedAgain = yield* owner.setRejection(rejection(SECOND_HOUR, true, commonsSnapshotTakenOn(1, '2026-05-01').id), SECOND_HOUR);
      const listed = yield* owner.listRejections;

      assertSome(fresh, true);
      assertNone(rejectedAgain);
      assert.lengthOf(listed, MAX_REJECTIONS);
    });
  });

  it.effect('keep at most MAX_REJECTIONS taken-back rows: an undo of another snapshot is not kept past it, one of a kept row still is', () => {
    return Effect.gen(function* () {
      const { owner, rejectionRows } = yield* choices;

      yield* Effect.forEach(
        Array.range(1, MAX_REJECTIONS),
        (pageId) => {
          return owner.setRejection(rejection(FIRST, false, commonsSnapshotTakenOn(pageId, '2026-05-01').id), FIRST);
        },
        {
          concurrency: 1,
        },
      );

      const refused = yield* owner.setRejection(rejection(SECOND, false, commonsSnapshotTakenOn(MAX_REJECTIONS + 1, '2026-05-01').id), SECOND);
      const repeated = yield* owner.setRejection(rejection(SECOND, false, commonsSnapshotTakenOn(1, '2026-05-01').id), SECOND);
      const { count } = yield* rejectionRows;

      assertNone(refused);
      assertSome(repeated, false);
      assert.strictEqual(count, MAX_REJECTIONS);
    });
  });

  it.effect('answer the row as it stands for a rejection older than the undo of a snapshot, also at the most rejections', () => {
    return Effect.gen(function* () {
      const { owner } = yield* choices;
      yield* owner.setRejection(rejection(SECOND, false), SECOND);

      yield* Effect.forEach(
        Array.range(2, MAX_REJECTIONS + 1),
        (pageId) => {
          return owner.setRejection(rejection(SECOND, true, commonsSnapshotTakenOn(pageId, '2026-05-01').id), SECOND);
        },
        {
          concurrency: 1,
        },
      );

      const earlier = yield* owner.setRejection(rejection(FIRST, true), SECOND);

      assertSome(earlier, false);
    });
  });

  it.effect('forget an undo a day after its press, and keep a rejection', () => {
    return Effect.gen(function* () {
      const { owner, rejectionRows } = yield* choices;
      yield* owner.setRejection(rejection(FIRST, true), FIRST);
      yield* owner.setRejection(rejection(SECOND, false, BEN.id), SECOND);

      yield* owner.setRejection(rejection(DAYS_LATER, true, commonsSnapshotTakenOn(3, '2026-05-03').id), DAYS_LATER);

      const { count } = yield* rejectionRows;

      assert.strictEqual(count, 2);
    });
  });

  it.effect('stay each user their own for a rejection and its undo', () => {
    return Effect.gen(function* () {
      const { other, owner } = yield* choices;
      yield* owner.setRejection(rejection(FIRST, true), FIRST);
      yield* other.setRejection(rejection(SECOND, false), SECOND);

      assert.deepStrictEqual([yield* owner.listRejections, yield* other.listRejections], [[ADA.id], []]);
    });
  });
});
