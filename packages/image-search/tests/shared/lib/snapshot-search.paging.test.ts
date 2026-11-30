import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, Order, Predicate, Ref } from 'effect';

import { REQUEST_BUDGET } from '#src/shared/lib/snapshot-scan.ts';
import { searchSnapshots } from '#src/shared/lib/snapshot-search.ts';
import { PAGE_TARGET, ProviderStatusSchema } from '#src/shared/model/snapshot-page.ts';
import { eligible, FIRST_PAGE, idsOf, onTestDay, providerAnswering, providerByContinuation, providerPaging, takenOn, withProviders } from '#tests/helpers/snapshot-providers.ts';
import { snapshotWith } from '#tests/helpers/snapshots.ts';

describe('Snapshot search paging', () => {
  it.effect('keeps requesting pages, each continuing the last, until it holds a full page of eligible snapshots and ends the page there', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const { provider, searches } = yield* providerPaging([eligible(1, 25), eligible(100, 25), eligible(200, 25)]);

      const page = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(provider));
      const seen = yield* Ref.get(searches);

      assert.deepStrictEqual([page.snapshots.length, seen.length, page.scan.requests, page.scan.candidates, page.scan.isBudgetSpent, Predicate.isUndefined(page.nextCursor)], [PAGE_TARGET, 2, 2, PAGE_TARGET, false, false]);
    });
  });

  it.effect('continues right after the last snapshot of a full page, so no snapshot is skipped or shown twice', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const { provider } = yield* providerByContinuation([eligible(1, 25), eligible(100, 25)]);

      const first = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(provider));

      const cursor = yield* Effect.fromNullishOr(first.nextCursor);

      const second = yield* searchSnapshots({
        ...FIRST_PAGE,
        cursor,
      }).pipe(withProviders(provider));

      assert.lengthOf(first.snapshots, PAGE_TARGET);
      assert.deepStrictEqual(Array.sort(idsOf([...first.snapshots, ...second.snapshots]), Order.String), Array.sort(idsOf([...eligible(1, 25), ...eligible(100, 25)]), Order.String));
      assert.lengthOf(second.snapshots, 10);
      assert.isUndefined(second.nextCursor);
    });
  });

  it.effect('ends a page at the page size the search names and continues right after its last snapshot', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const { provider } = yield* providerByContinuation([eligible(1, 25)]);

      const first = yield* searchSnapshots({
        ...FIRST_PAGE,
        pageSize: 12,
      }).pipe(withProviders(provider));

      const afterFirst = yield* Effect.fromNullishOr(first.nextCursor);

      const second = yield* searchSnapshots({
        ...FIRST_PAGE,
        cursor: afterFirst,
        pageSize: 12,
      }).pipe(withProviders(provider));

      const afterSecond = yield* Effect.fromNullishOr(second.nextCursor);

      const third = yield* searchSnapshots({
        ...FIRST_PAGE,
        cursor: afterSecond,
        pageSize: 12,
      }).pipe(withProviders(provider));

      assert.deepStrictEqual([first.snapshots.length, second.snapshots.length, third.snapshots.length, Predicate.isUndefined(third.nextCursor)], [12, 12, 1, true]);
      assert.deepStrictEqual(Array.sort(idsOf([...first.snapshots, ...second.snapshots, ...third.snapshots]), Order.String), Array.sort(idsOf(eligible(1, 25)), Order.String));
    });
  });

  it.effect('fills a page up to the default size when the search names none, and ends it without a cursor when the results end', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const { provider } = yield* providerByContinuation([eligible(1, 25)]);

      const page = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(provider));

      assert.deepStrictEqual([page.snapshots.length, Predicate.isUndefined(page.nextCursor)], [25, true]);
    });
  });

  it.effect('sends the first search with no continuation and each next one with the continuation of the page before', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const { provider, searches } = yield* providerPaging([eligible(1, 15), eligible(100, 15), eligible(200, 15), eligible(300, 15)]);

      yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(provider));
      const seen = yield* Ref.get(searches);

      assert.deepStrictEqual(
        Array.map(seen, (search) => {
          return search.continuation;
        }),
        [
          Option.none(),
          Option.some({
            continue: 'gsroffset||',
            gsroffset: '50',
          }),
          Option.some({
            continue: 'gsroffset||',
            gsroffset: '100',
          }),
        ],
      );
    });
  });

  it.effect('counts the unreadable files of a page as candidates dropped by the unreadable rule', () => {
    return Effect.gen(function* () {
      yield* onTestDay;

      const { provider } = yield* providerAnswering([takenOn(1, '2025-01-01')], Option.none(), {
        unreadable: 3,
      });

      const page = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(provider));

      assert.deepStrictEqual([page.scan.candidates, page.scan.dropped.unreadable, page.snapshots.length], [4, 3, 1]);
    });
  });

  it.effect('stops at the request budget while the provider has more and says so', () => {
    return Effect.gen(function* () {
      yield* onTestDay;

      const { provider, searches } = yield* providerPaging(
        Array.makeBy(6, () => {
          return [takenOn(1, '2019-01-01')];
        }),
      );

      const page = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(provider));
      const seen = yield* Ref.get(searches);

      assert.deepStrictEqual([seen.length, page.scan.isBudgetSpent, Predicate.isUndefined(page.nextCursor)], [REQUEST_BUDGET, true, false]);
    });
  });

  it.effect('stops when the provider results end, even below the budget, with the budget not spent', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const { provider } = yield* providerPaging([eligible(1, 3), eligible(10, 3)]);

      const page = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(provider));

      assert.deepStrictEqual([page.scan.requests, page.scan.isBudgetSpent, page.nextCursor], [2, false, undefined]);
    });
  });

  it.effect('does not spend the budget when the last request fills the page', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const { provider } = yield* providerPaging([eligible(1, 10), eligible(20, 10), eligible(40, 10), eligible(60, 10), eligible(80, 10)]);

      const page = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(provider));

      assert.deepStrictEqual([page.scan.requests, page.snapshots.length, page.scan.isBudgetSpent], [REQUEST_BUDGET, 40, false]);
    });
  });

  it.effect('tallies the drops of every rule across every candidate it judged', () => {
    return Effect.gen(function* () {
      yield* onTestDay;

      const { provider } = yield* providerPaging([
        [
          takenOn(1, '2019-01-01'),
          takenOn(2, '2019-01-01'),
          snapshotWith(3, {
            licence: {
              kind: 'cc-by-nd',
            },
          }),
          snapshotWith(4, {
            authenticity: {
              reasons: ['Category: AI-generated images'],
              status: 'ai-generated',
            },
          }),
          takenOn(5, '2025-01-01'),
        ],
      ]);

      const page = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(provider));

      assert.deepStrictEqual(page.scan, {
        candidates: 5,
        dropped: {
          aspect: 0,
          authenticity: 1,
          camera: 0,
          'capture-date': 2,
          licence: 1,
          location: 0,
          orientation: 0,
          resolution: 0,
          setting: 0,
          unreadable: 0,
        },
        isBudgetSpent: false,
        providers: [
          {
            provider: 'commons',
            status: ProviderStatusSchema.cases.Ok.make({}),
          },
        ],
        requests: 1,
        stalled: false,
      });
    });
  });

  it.effect('ranks the edited snapshots after the others', () => {
    return Effect.gen(function* () {
      yield* onTestDay;

      const { provider } = yield* providerPaging([
        [
          snapshotWith(1, {
            authenticity: {
              reasons: [],
              status: 'edited',
            },
          }),
          takenOn(2, '2025-01-01'),
        ],
      ]);

      const page = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(provider));

      assert.deepStrictEqual(idsOf(page.snapshots), ['commons:2', 'commons:1']);
    });
  });
});
