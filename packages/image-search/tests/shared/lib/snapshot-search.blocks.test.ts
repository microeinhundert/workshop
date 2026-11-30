import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Option, Predicate, Ref } from 'effect';
import { TestClock } from 'effect/testing';

import { memoryProviderBlocks } from '#src/shared/lib/memory-provider-blocks.ts';
import { searchSnapshots } from '#src/shared/lib/snapshot-search.ts';
import { ProviderBlocks } from '#src/shared/model/provider-blocks.ts';
import { ProviderRateLimited } from '#src/shared/model/snapshot-failures.ts';
import { ProviderStatusSchema } from '#src/shared/model/snapshot-page.ts';
import { FIRST_PAGE, onTestDay, providerAnswering, providerFailure, providerScripted, takenOn, withProviders } from '#tests/helpers/snapshot-providers.ts';

/**
 * An Openverse provider that is rate-limited on every search, asking to wait the seconds.
 */
const rateLimited = (retryAfter?: number) => {
  return providerScripted('openverse', () => {
    return Effect.fail(
      providerFailure(
        'openverse',
        ProviderRateLimited.make(
          Predicate.isUndefined(retryAfter)
            ? {}
            : {
                retryAfter,
              },
        ),
      ),
    );
  });
};

/**
 * The status the finder lists for the provider on a page.
 */
const statusOf = (
  page: {
    readonly scan: {
      readonly providers: readonly {
        readonly provider: string;
        readonly status: unknown;
      }[];
    };
  },
  provider: string,
) => {
  return Option.map(
    Array.findFirst(page.scan.providers, (entry) => {
      return entry.provider === provider;
    }),
    (entry) => {
      return entry.status;
    },
  );
};

describe('Snapshot search of providers that asked to wait', () => {
  it.effect('does not ask a provider again until its Retry-After wait ends, and lists it as rate-limited while the page stalls on it', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const blocks = yield* memoryProviderBlocks;
      const commons = yield* providerAnswering([takenOn(1, '2025-01-01')], Option.none());
      const openverse = yield* rateLimited(30);
      const search = searchSnapshots(FIRST_PAGE).pipe(Effect.provideService(ProviderBlocks, blocks), withProviders(commons.provider, openverse.provider));

      yield* search;
      yield* TestClock.adjust(Duration.seconds(10));
      const page = yield* search;
      const asked = yield* Ref.get(openverse.searches);

      assert.strictEqual(asked.length, 1);
      assert.deepStrictEqual(
        statusOf(page, 'openverse'),
        Option.some(
          ProviderStatusSchema.cases.Failed.make({
            message: 'openverse failed',
            reason: ProviderRateLimited.make({
              retryAfter: 20,
            }),
          }),
        ),
      );
      assert.deepStrictEqual([page.snapshots.length, page.scan.stalled], [0, true]);
    });
  });

  it.effect('asks the provider again once its wait has ended', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const blocks = yield* memoryProviderBlocks;
      const commons = yield* providerAnswering([], Option.none());
      const openverse = yield* rateLimited(30);
      const search = searchSnapshots(FIRST_PAGE).pipe(Effect.provideService(ProviderBlocks, blocks), withProviders(commons.provider, openverse.provider));

      yield* search;
      yield* TestClock.adjust(Duration.seconds(30));
      yield* search;
      const asked = yield* Ref.get(openverse.searches);

      assert.strictEqual(asked.length, 2);
    });
  });

  it.effect('blocks nothing when the provider named no wait', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const blocks = yield* memoryProviderBlocks;
      const commons = yield* providerAnswering([], Option.none());
      const openverse = yield* rateLimited();
      const search = searchSnapshots(FIRST_PAGE).pipe(Effect.provideService(ProviderBlocks, blocks), withProviders(commons.provider, openverse.provider));

      yield* search;
      yield* search;
      const asked = yield* Ref.get(openverse.searches);

      assert.strictEqual(asked.length, 2);
    });
  });

  it.effect('fails naming the provider when every provider is under a wait', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const blocks = yield* memoryProviderBlocks;
      const openverse = yield* rateLimited(30);
      const search = searchSnapshots(FIRST_PAGE).pipe(Effect.provideService(ProviderBlocks, blocks), withProviders(openverse.provider));

      yield* search.pipe(Effect.flip);
      const failure = yield* search.pipe(Effect.flip);
      const asked = yield* Ref.get(openverse.searches);

      assert.deepStrictEqual([asked.length, Predicate.isTagged(failure, 'SnapshotProviderError') ? failure.provider : ''], [1, 'openverse']);
    });
  });

  it.effect('never extends a block by searching while it lasts, even in steps of a fraction of a second', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const blocks = yield* memoryProviderBlocks;
      const commons = yield* providerAnswering([], Option.none());
      const openverse = yield* rateLimited(30);
      const search = searchSnapshots(FIRST_PAGE).pipe(Effect.provideService(ProviderBlocks, blocks), withProviders(commons.provider, openverse.provider));

      yield* search;
      yield* TestClock.adjust(Duration.millis(10_500));
      yield* search;
      yield* TestClock.adjust(Duration.millis(10_500));
      yield* search;
      yield* TestClock.adjust(Duration.millis(9000));
      yield* search;
      const asked = yield* Ref.get(openverse.searches);

      assert.strictEqual(asked.length, 2);
    });
  });
});
