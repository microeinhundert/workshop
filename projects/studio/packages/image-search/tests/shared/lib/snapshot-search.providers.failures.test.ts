import { assert, describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Array, Effect, Option, Predicate, Ref } from 'effect';

import { searchSnapshots } from '#src/shared/lib/snapshot-search.ts';
import { ProviderRateLimited, ProviderUnavailable } from '#src/shared/model/snapshot-failures.ts';
import { PAGE_TARGET, ProviderStatusSchema } from '#src/shared/model/snapshot-page.ts';
import { AFTER_FIRST_PAGE, eligible, FIRST_PAGE, onTestDay, providerAnswering, providerFailingOnce, providerFailure, providerPaging, providerScripted, takenOn, withProviders } from '#tests/helpers/snapshot-providers.ts';

describe('Snapshot search over several providers that fail', () => {
  it.effect('keeps the other provider results and names the failure of the provider that is rate-limited, asking it no more', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const commons = yield* providerPaging([eligible(1, 25), eligible(100, 25), eligible(200, 25)]);

      const openverse = yield* providerScripted('openverse', () => {
        return Effect.fail(
          providerFailure(
            'openverse',
            ProviderRateLimited.make({
              retryAfter: 30,
            }),
          ),
        );
      });

      const page = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(commons.provider, openverse.provider));
      const asked = yield* Ref.get(openverse.searches);

      const status = Array.findFirst(page.scan.providers, (scan) => {
        return scan.provider === 'openverse';
      });

      assert.strictEqual(page.snapshots.length, PAGE_TARGET);
      assert.strictEqual(asked.length, 1);

      deepStrictEqual(
        Option.map(status, (scan) => {
          return scan.status;
        }),
        Option.some(
          ProviderStatusSchema.cases.Failed.make({
            message: 'openverse failed',
            reason: ProviderRateLimited.make({
              retryAfter: 30,
            }),
          }),
        ),
      );
    });
  });

  it.effect('asks a provider that failed again from where it was on the next page, never from the first page of the others', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const commons = yield* providerAnswering([], Option.some(AFTER_FIRST_PAGE));

      const openverse = yield* providerFailingOnce('openverse', ProviderUnavailable.make());

      const providers = [commons.provider, openverse.provider];
      const first = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(...providers));
      const cursor = yield* Effect.fromOption(Option.fromUndefinedOr(first.nextCursor));

      yield* searchSnapshots({
        ...FIRST_PAGE,
        cursor,
      }).pipe(withProviders(...providers));

      const searches = yield* Ref.get(openverse.searches);

      assert.deepStrictEqual(
        Array.map(searches, (search) => {
          return search.continuation;
        }),
        [Option.none(), Option.none()],
      );
    });
  });

  it.effect('fails with the first provider failure when every provider failed', () => {
    return Effect.gen(function* () {
      yield* onTestDay;

      const commons = yield* providerScripted('commons', () => {
        return Effect.fail(providerFailure('commons', ProviderUnavailable.make()));
      });

      const openverse = yield* providerScripted('openverse', () => {
        return Effect.fail(providerFailure('openverse', ProviderRateLimited.make({})));
      });

      const failure = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(commons.provider, openverse.provider), Effect.flip);

      assert.strictEqual(Predicate.isTagged(failure, 'SnapshotProviderError') ? failure.provider : '', 'commons');
    });
  });

  it.effect('treats a provider whose continuation does not fit a cursor as failed and keeps the others', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const commons = yield* providerAnswering([takenOn(1, '2025-01-01')], Option.none());

      const openverse = yield* providerAnswering(
        [],
        Option.some({
          page: 'not-a-page',
        }),
        {
          name: 'openverse',
        },
      );

      const page = yield* searchSnapshots(FIRST_PAGE).pipe(withProviders(commons.provider, openverse.provider));

      assert.deepStrictEqual(
        Array.map(page.scan.providers, (scan) => {
          return scan.status._tag;
        }),
        ['Ok', 'Failed'],
      );
    });
  });
});
