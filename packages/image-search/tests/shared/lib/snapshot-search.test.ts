import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, pipe, Predicate, Ref, String } from 'effect';

import { REQUEST_BUDGET, searchSnapshots } from '#src/shared/lib/snapshot-search.ts';
import { SnapshotCursorSchema } from '#src/shared/model/snapshot-cursor.ts';
import { SnapshotProvider } from '#src/shared/model/snapshot-provider.ts';
import { AFTER_FIRST_PAGE, FIRST_PAGE, idsOf, onTestDay, providerAnswering, takenOn } from '#tests/helpers/snapshot-providers.ts';

describe('Snapshot search', () => {
  it.effect('keeps only the snapshots captured inside the five-year window', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const provider = yield* providerAnswering([takenOn(1, '2021-11-27'), takenOn(2, '2021-11-28'), takenOn(3, '2026-11-29')], Option.none());

      const page = yield* searchSnapshots(FIRST_PAGE).pipe(Effect.provideService(SnapshotProvider, provider.provider));

      assert.deepStrictEqual(idsOf(page.snapshots), ['commons:2']);
    });
  });

  it.effect('continues where the cursor of the last page left off', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const provider = yield* providerAnswering([], Option.some(AFTER_FIRST_PAGE));

      const first = yield* searchSnapshots(FIRST_PAGE).pipe(Effect.provideService(SnapshotProvider, provider.provider));
      const cursor = yield* Effect.fromOption(Option.fromUndefinedOr(first.nextCursor));

      yield* searchSnapshots({
        ...FIRST_PAGE,
        cursor,
      }).pipe(Effect.provideService(SnapshotProvider, provider.provider));

      const searches = yield* Ref.get(provider.searches);

      assert.deepStrictEqual(
        Array.map(searches, (search) => {
          return search.continuation;
        }),
        [...Array.replicate(Option.none(), 1), ...Array.replicate(Option.some(AFTER_FIRST_PAGE), REQUEST_BUDGET * 2 - 1)],
      );
    });
  });

  it.effect('ends with no cursor once the provider has no more', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const provider = yield* providerAnswering([], Option.none());

      const page = yield* searchSnapshots(FIRST_PAGE).pipe(Effect.provideService(SnapshotProvider, provider.provider));

      assert.isUndefined(page.nextCursor);
    });
  });

  it.effect('refuses a cursor the finder did not issue', () => {
    return Effect.gen(function* () {
      const provider = yield* providerAnswering([], Option.none());

      const failure = yield* searchSnapshots({
        ...FIRST_PAGE,
        cursor: SnapshotCursorSchema.make('not-a-cursor'),
      }).pipe(Effect.provideService(SnapshotProvider, provider.provider), Effect.flip);

      assert.strictEqual(failure._tag, 'SnapshotCursorError');
    });
  });

  it.effect('fails as an invalid provider response when the continuation does not fit a cursor', () => {
    return Effect.gen(function* () {
      yield* onTestDay;

      const provider = yield* providerAnswering(
        [],
        Option.some({
          continue: 'gsroffset||',
          gsroffset: pipe('x', String.repeat(5000)),
        }),
      );

      const failure = yield* searchSnapshots(FIRST_PAGE).pipe(Effect.provideService(SnapshotProvider, provider.provider), Effect.flip);

      assert.isTrue(Predicate.isTagged(failure, 'SnapshotProviderError'));
      assert.strictEqual(Predicate.isTagged(failure, 'SnapshotProviderError') ? failure.reason._tag : '', 'ProviderResponseInvalid');
    });
  });
});
