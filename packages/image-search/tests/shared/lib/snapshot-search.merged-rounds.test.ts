import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, Schema } from 'effect';

import { searchSnapshots } from '#src/shared/lib/snapshot-search.ts';
import { CaptureDateEvidence } from '#src/shared/model/capture-date.ts';
import { SnapshotCursorSchema } from '#src/shared/model/snapshot-cursor.ts';
import { originOf } from '#src/shared/model/snapshot-origins.ts';
import { eligible, FIRST_PAGE, idsOf, onTestDay, providerAnswering, withProviders } from '#tests/helpers/snapshot-providers.ts';
import { openverseSnapshotWith, snapshotWith } from '#tests/helpers/snapshots.ts';

/**
 * The cursor whose position is the given JSON text.
 */
const cursorOf = (json: string) => {
  return Schema.encodeEffect(Schema.StringFromBase64Url)(json).pipe(
    Effect.map((text) => {
      return SnapshotCursorSchema.make(text);
    }),
  );
};

describe('Snapshot search over rounds of several providers', () => {
  it.effect('shows a photograph two providers list once across pages, with both origins', () => {
    return Effect.gen(function* () {
      yield* onTestDay;

      const twin = openverseSnapshotWith(9, {
        alsoFrom: [originOf(snapshotWith(3))],
      });

      const commons = yield* providerAnswering(eligible(1, 5), Option.none());
      const openverse = yield* providerAnswering([twin, openverseSnapshotWith(10)], Option.none());

      const first = yield* searchSnapshots({
        ...FIRST_PAGE,
        pageSize: 3,
      }).pipe(withProviders(commons.provider, openverse.provider));

      const cursor = yield* Effect.fromNullishOr(first.nextCursor);

      const second = yield* searchSnapshots({
        ...FIRST_PAGE,
        cursor,
        pageSize: 3,
      }).pipe(withProviders(commons.provider, openverse.provider));

      const shown = [...idsOf(first.snapshots), ...idsOf(second.snapshots)];

      const merged = Array.findFirst(first.snapshots, (snapshot) => {
        return snapshot.id === snapshotWith(3).id;
      });

      assert.lengthOf(shown, 5);
      assert.lengthOf(Array.dedupe(shown), 5);
      assert.notInclude(shown, twin.id);

      assert.deepStrictEqual(
        Option.map(merged, (snapshot) => {
          return snapshot.alsoFrom;
        }),
        Option.some([originOf(twin)]),
      );
    });
  });

  it.effect('judges an ineligible record with its twin, so the twin is not kept and nothing is counted twice', () => {
    return Effect.gen(function* () {
      yield* onTestDay;

      const old = snapshotWith(1, {
        captureDate: CaptureDateEvidence.cases.Known.make({
          date: '2019-01-01',
          precision: 'day',
          source: 'description',
        }),
      });

      const commons = yield* providerAnswering([old], Option.none());

      const openverse = yield* providerAnswering(
        [
          openverseSnapshotWith(2, {
            alsoFrom: [originOf(old)],
          }),
        ],
        Option.none(),
      );

      const page = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(commons.provider, openverse.provider));

      assert.deepStrictEqual([page.snapshots.length, page.scan.candidates, page.scan.dropped['capture-date']], [0, 1, 1]);
    });
  });

  it.effect('ends the round when a cursor claims as many candidates as the bound allows and the round holds fewer', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const commons = yield* providerAnswering(eligible(1, 5), Option.none());
      const cursor = yield* cursorOf('{"skipped":120}');

      const page = yield* searchSnapshots({
        ...FIRST_PAGE,
        cursor,
      }).pipe(withProviders(commons.provider));

      assert.deepStrictEqual([page.snapshots.length, page.nextCursor], [0, undefined]);
    });
  });

  it.effect('refuses a cursor that claims more candidates than a round holds', () => {
    return Effect.gen(function* () {
      const commons = yield* providerAnswering([], Option.none());
      const cursor = yield* cursorOf('{"skipped":999999999}');

      const failure = yield* searchSnapshots({
        ...FIRST_PAGE,
        cursor,
      }).pipe(withProviders(commons.provider), Effect.flip);

      assert.strictEqual(failure._tag, 'SnapshotCursorError');
    });
  });
});
