import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Function, Option } from 'effect';

import { searchSnapshots } from '#src/shared/lib/snapshot-search.ts';
import { SnapshotCursorSchema } from '#src/shared/model/snapshot-cursor.ts';
import { ProviderRateLimited, ProviderUnavailable, type SnapshotProviderFailureReason } from '#src/shared/model/snapshot-failures.ts';
import { type ProviderScan, ProviderStatusSchema } from '#src/shared/model/snapshot-page.ts';
import { eligible, FIRST_PAGE, idsOf, onTestDay, providerFailure, providerScripted, withProviders } from '#tests/helpers/snapshot-providers.ts';
import { openverseSnapshotWith } from '#tests/helpers/snapshots.ts';

/**
 * How Openverse answered a page.
 */
const openverseStatusOf = (scans: readonly ProviderScan[]) => {
  return Option.map(
    Array.findFirst(scans, (scan) => {
      return scan.provider === 'openverse';
    }),
    (scan) => {
      return scan.status;
    },
  );
};

/**
 * Searches pages of three snapshots through Commons (five snapshots) and Openverse (two, none eligible: Openverse states no
 * capture date), where Openverse fails its second request with the reason and answers every other one, so the second page
 * is asked while it fails. Each search continues after the cursor it is given, if it is given one.
 */
const pagesWhileFailing = Effect.fnUntraced(function* (reason: SnapshotProviderFailureReason) {
  const commons = yield* providerScripted('commons', () => {
    return Effect.succeed({
      candidates: eligible(1, 5),
      continuation: Option.none(),
    });
  });

  const openverse = yield* providerScripted('openverse', (_search, call) => {
    if (call === 1) {
      return Effect.fail(providerFailure('openverse', reason));
    }

    return Effect.succeed({
      candidates: [openverseSnapshotWith(10), openverseSnapshotWith(11)],
      continuation: Option.none(),
    });
  });

  return (cursor: Option.Option<string>) => {
    return searchSnapshots({
      ...FIRST_PAGE,
      ...Option.match(cursor, {
        onNone: Function.constant({}),
        onSome: (text) => {
          return {
            cursor: SnapshotCursorSchema.make(text),
          };
        },
      }),
      pageSize: 3,
    }).pipe(withProviders(commons.provider, openverse.provider));
  };
});

describe('Snapshot search resuming a round', () => {
  it.effect('shows nothing of the round while a provider that formed it fails, then continues it where it was when it recovers', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const search = yield* pagesWhileFailing(ProviderUnavailable.make());

      const first = yield* search(Option.none());
      const second = yield* search(Option.fromNullishOr(first.nextCursor));
      const third = yield* search(Option.fromNullishOr(second.nextCursor));
      const shown = idsOf([...first.snapshots, ...third.snapshots]);

      assert.deepStrictEqual(idsOf(second.snapshots), []);
      assert.strictEqual(second.nextCursor, first.nextCursor);

      assert.deepStrictEqual(
        Option.map(openverseStatusOf(second.scan.providers), (status) => {
          return status._tag;
        }),
        Option.some('Failed'),
      );

      assert.lengthOf(shown, 5);
      assert.lengthOf(Array.dedupe(shown), 5);
      assert.isUndefined(third.nextCursor);
    });
  });

  it.effect('treats a provider that is rate-limited the same way, naming its wait', () => {
    return Effect.gen(function* () {
      yield* onTestDay;

      const search = yield* pagesWhileFailing(
        ProviderRateLimited.make({
          retryAfter: 30,
        }),
      );

      const first = yield* search(Option.none());
      const second = yield* search(Option.fromNullishOr(first.nextCursor));

      assert.deepStrictEqual(idsOf(second.snapshots), []);

      assert.deepStrictEqual(
        openverseStatusOf(second.scan.providers),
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
});
