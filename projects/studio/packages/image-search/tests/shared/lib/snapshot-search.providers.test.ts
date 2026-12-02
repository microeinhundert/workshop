import { assert, describe, it } from '@effect/vitest';
import { Array, Deferred, Effect, Option, Ref } from 'effect';

import { REQUEST_BUDGET } from '#src/shared/lib/snapshot-scan.ts';
import { searchSnapshots } from '#src/shared/lib/snapshot-search.ts';
import { originOf } from '#src/shared/model/snapshot-origins.ts';
import type { SnapshotSearchStart } from '#src/shared/model/snapshot-page.ts';
import { AFTER_FIRST_PAGE, FIRST_PAGE, idsOf, onTestDay, providerAnswering, providerPaging, providerScripted, takenOn, withProviders } from '#tests/helpers/snapshot-providers.ts';
import { openverseSnapshotWith, snapshotWith } from '#tests/helpers/snapshots.ts';

/**
 * Where Openverse continues after its first page.
 */
const OPENVERSE_AFTER_FIRST = {
  page: '2',
};

describe('Snapshot search over several providers', () => {
  it.effect('asks every provider for its first page at once and shows their results in one gallery, each with its status', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const commons = yield* providerAnswering([takenOn(1, '2025-01-01')], Option.none());

      const openverse = yield* providerAnswering(
        [
          openverseSnapshotWith(2, {
            captureDate: takenOn(2, '2025-01-01').captureDate,
          }),
        ],
        Option.none(),
        {
          name: 'openverse',
        },
      );

      const page = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(commons.provider, openverse.provider));

      assert.deepStrictEqual(idsOf(page.snapshots), [snapshotWith(1).id, openverseSnapshotWith(2).id]);
      assert.deepStrictEqual(
        Array.map(page.scan.providers, (scan) => {
          return [scan.provider, scan.status._tag];
        }),
        [
          ['commons', 'Ok'],
          ['openverse', 'Ok'],
        ],
      );
    });
  });

  it.effect('asks the providers concurrently: the first answers only once the second has been asked', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const secondAsked = yield* Deferred.make<void>();

      const first = yield* providerScripted('commons', () => {
        return Deferred.await(secondAsked).pipe(
          Effect.as({
            candidates: [],
            continuation: Option.none(),
          }),
        );
      });

      const second = yield* providerScripted('openverse', () => {
        return Deferred.succeed(secondAsked, undefined).pipe(
          Effect.as({
            candidates: [],
            continuation: Option.none(),
          }),
        );
      });

      const page = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(first.provider, second.provider));

      assert.strictEqual(page.scan.requests, 2);
    });
  });

  it.effect('shows a photograph both providers list once, with each origin kept', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const commons = yield* providerAnswering([takenOn(77, '2025-01-01')], Option.none());

      const openverse = yield* providerAnswering(
        [
          openverseSnapshotWith(5, {
            alsoFrom: [originOf(snapshotWith(77))],
          }),
        ],
        Option.none(),
        {
          name: 'openverse',
        },
      );

      const page = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(commons.provider, openverse.provider));

      assert.deepStrictEqual(idsOf(page.snapshots), [snapshotWith(77).id]);
      assert.deepStrictEqual(page.snapshots[0]?.alsoFrom, [originOf(openverseSnapshotWith(5))]);
      assert.strictEqual(page.scan.candidates, 1);
    });
  });

  it.effect('adds the origin of a later listing to the photograph a page already shows', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const commons = yield* providerPaging([[takenOn(77, '2025-01-01')], []]);

      const openverse = yield* providerScripted('openverse', (_search, call) => {
        return Effect.succeed(
          call === 0
            ? {
                candidates: [],
                continuation: Option.some(OPENVERSE_AFTER_FIRST),
              }
            : {
                candidates: [
                  openverseSnapshotWith(5, {
                    alsoFrom: [originOf(snapshotWith(77))],
                  }),
                ],
                continuation: Option.none(),
              },
        );
      });

      const page = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(commons.provider, openverse.provider));

      assert.deepStrictEqual(idsOf(page.snapshots), [snapshotWith(77).id]);
      assert.deepStrictEqual(page.snapshots[0]?.alsoFrom, [originOf(openverseSnapshotWith(5))]);
    });
  });

  it.effect('judges an Openverse photograph without a capture date by the strict date rule, never by its indexing time', () => {
    return Effect.gen(function* () {
      yield* onTestDay;

      const openverse = yield* providerAnswering([openverseSnapshotWith(1), openverseSnapshotWith(2)], Option.none(), {
        name: 'openverse',
      });

      const page = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(openverse.provider));

      assert.deepStrictEqual([page.snapshots.length, page.scan.dropped['capture-date']], [0, 2]);
    });
  });

  it.effect('bounds the requests to the budget of each provider', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const commons = yield* providerAnswering([], Option.some(AFTER_FIRST_PAGE));

      const openverse = yield* providerAnswering([], Option.some(OPENVERSE_AFTER_FIRST), {
        name: 'openverse',
      });

      const page = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(commons.provider, openverse.provider));

      assert.deepStrictEqual([page.scan.requests, page.scan.isBudgetSpent], [REQUEST_BUDGET * 2, true]);
    });
  });

  it.effect('keeps a provider that has ended ended: the next page never asks it again', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const commons = yield* providerAnswering([], Option.none());

      const openverse = yield* providerAnswering([], Option.some(OPENVERSE_AFTER_FIRST), {
        name: 'openverse',
      });

      const providers = [commons.provider, openverse.provider];
      const first = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(...providers));
      const cursor = yield* Effect.fromOption(Option.fromUndefinedOr(first.nextCursor));

      yield* searchSnapshots({
        ...FIRST_PAGE,
        cursor,
      }).pipe(withProviders(...providers));

      const asked = yield* Ref.get(commons.searches);

      assert.strictEqual(asked.length, 1);
    });
  });

  it.effect('continues each provider from its own position in the one cursor', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const commons = yield* providerAnswering([], Option.some(AFTER_FIRST_PAGE));

      const openverse = yield* providerAnswering([], Option.some(OPENVERSE_AFTER_FIRST), {
        name: 'openverse',
      });

      const providers = [commons.provider, openverse.provider];
      const first = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(...providers));
      const cursor = yield* Effect.fromOption(Option.fromUndefinedOr(first.nextCursor));

      yield* searchSnapshots({
        ...FIRST_PAGE,
        cursor,
      }).pipe(withProviders(...providers));

      const seen = yield* Ref.get(openverse.searches);

      assert.deepStrictEqual(seen[REQUEST_BUDGET]?.continuation, Option.some(OPENVERSE_AFTER_FIRST));
    });
  });

  it.effect('starts a provider the cursor does not name at its first page', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const commons = yield* providerAnswering([], Option.some(AFTER_FIRST_PAGE));
      const first = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(commons.provider));
      const cursor = yield* Effect.fromOption(Option.fromUndefinedOr(first.nextCursor));

      const openverse = yield* providerAnswering([], Option.none(), {
        name: 'openverse',
      });

      const start: SnapshotSearchStart = {
        ...FIRST_PAGE,
        cursor,
      };

      yield* searchSnapshots(start).pipe(withProviders(commons.provider, openverse.provider));

      const seen = yield* Ref.get(openverse.searches);

      assert.deepStrictEqual(seen[0]?.continuation, Option.none());
    });
  });
});
