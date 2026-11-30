import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Function, Option, Ref } from 'effect';
import { TestClock } from 'effect/testing';

import { memoryProviderBlocks } from '#src/shared/lib/memory-provider-blocks.ts';
import { searchSnapshots } from '#src/shared/lib/snapshot-search.ts';
import { ProviderBlocks } from '#src/shared/model/provider-blocks.ts';
import { SnapshotCursorSchema } from '#src/shared/model/snapshot-cursor.ts';
import { ProviderNotConfigured, ProviderRateLimited, ProviderUnavailable, type SnapshotProviderFailureReason } from '#src/shared/model/snapshot-failures.ts';
import { originOf } from '#src/shared/model/snapshot-origins.ts';
import { type ProviderScan, ProviderStatusSchema } from '#src/shared/model/snapshot-page.ts';
import { type SnapshotProviderPort, SnapshotProviders } from '#src/shared/model/snapshot-provider.ts';
import { START, walk } from '#tests/helpers/search-walk.ts';
import { eligible, FIRST_PAGE, idsOf, onTestDay, providerByContinuation, providerFailure, providerScripted } from '#tests/helpers/snapshot-providers.ts';
import { openverseSnapshotWith, snapshotWith } from '#tests/helpers/snapshots.ts';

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
 * Searches pages of the size given through the providers, which share the waits they ask for across the searches, each
 * continuing after the cursor it is given, if it is given one.
 */
const searcherOver = Effect.fnUntraced(function* (pageSize: number, ...providers: readonly SnapshotProviderPort[]) {
  const blocks = yield* memoryProviderBlocks;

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
      pageSize,
    }).pipe(
      Effect.provideService(
        SnapshotProviders,
        SnapshotProviders.of({
          providers,
        }),
      ),
      Effect.provideService(ProviderBlocks, blocks),
    );
  };
});

/**
 * A Commons that holds five eligible snapshots and ends there.
 */
const commonsOfFive = providerScripted('commons', () => {
  return Effect.succeed({
    candidates: eligible(1, 5),
    continuation: Option.none(),
  });
});

/**
 * An Openverse that holds two snapshots, none eligible (Openverse states no capture date), and fails its searches whose
 * number the reason is given for.
 */
const openverseFailing = (failingCalls: readonly number[], reason: SnapshotProviderFailureReason) => {
  return providerScripted('openverse', (_search, call) => {
    if (Array.contains(failingCalls, call)) {
      return Effect.fail(providerFailure('openverse', reason));
    }

    return Effect.succeed({
      candidates: [openverseSnapshotWith(10), openverseSnapshotWith(11)],
      continuation: Option.none(),
    });
  });
};

describe('Snapshot search resuming a round', () => {
  it.effect('shows nothing of the round while a provider that formed it fails, then continues it where it was when it recovers', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const commons = yield* commonsOfFive;
      const openverse = yield* openverseFailing([1], ProviderUnavailable.make());
      const search = yield* searcherOver(3, commons.provider, openverse.provider);

      const first = yield* search(Option.none());
      const second = yield* search(Option.fromNullishOr(first.nextCursor));
      const third = yield* search(Option.fromNullishOr(second.nextCursor));
      const shown = idsOf([...first.snapshots, ...third.snapshots]);

      assert.deepStrictEqual(idsOf(second.snapshots), []);
      assert.strictEqual(second.nextCursor, first.nextCursor);
      assert.isTrue(second.scan.stalled);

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

  it.effect('holds a rate-limited provider to its wait, asks nothing while it lasts and resumes the round once it ends', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const commons = yield* commonsOfFive;

      const openverse = yield* openverseFailing(
        [1],
        ProviderRateLimited.make({
          retryAfter: 30,
        }),
      );

      const search = yield* searcherOver(3, commons.provider, openverse.provider);

      const first = yield* search(Option.none());
      const second = yield* search(Option.fromNullishOr(first.nextCursor));
      yield* TestClock.adjust(Duration.seconds(10));
      const third = yield* search(Option.fromNullishOr(second.nextCursor));
      const asked = (yield* Ref.get(openverse.searches)).length;
      yield* TestClock.adjust(Duration.seconds(25));
      const fourth = yield* search(Option.fromNullishOr(third.nextCursor));
      const shown = idsOf([...first.snapshots, ...fourth.snapshots]);

      assert.deepStrictEqual([second.scan.stalled, third.scan.stalled, fourth.scan.stalled, second.nextCursor === first.nextCursor, third.nextCursor === first.nextCursor, asked], [true, true, false, true, true, 2]);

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

      assert.lengthOf(shown, 5);
      assert.lengthOf(Array.dedupe(shown), 5);
    });
  });

  it.effect('takes the round from the providers that answered when one that formed it fails for good, and ends that provider’s results so the search reaches its end', () => {
    return Effect.gen(function* () {
      yield* onTestDay;

      const commons = yield* providerScripted('commons', () => {
        return Effect.succeed({
          candidates: eligible(1, 6),
          continuation: Option.none(),
        });
      });

      const flickr = yield* providerScripted('flickr', (_search, call) => {
        if (call === 1) {
          return Effect.fail(providerFailure('flickr', ProviderNotConfigured.make()));
        }

        return Effect.succeed({
          candidates: eligible(100, 2),
          continuation: Option.none(),
        });
      });

      const search = yield* searcherOver(3, commons.provider, flickr.provider);

      const first = yield* search(Option.none());
      const second = yield* search(Option.fromNullishOr(first.nextCursor));

      assert.deepStrictEqual([second.scan.stalled, idsOf(second.snapshots).length, second.nextCursor], [false, 3, undefined]);
    });
  });

  it.effect('leaves out of a resumed round what was shown by its key, so no photograph is skipped when a member of the round fails for good', () => {
    return Effect.gen(function* () {
      yield* onTestDay;

      const commons = yield* providerScripted('commons', (_search, call) => {
        if (call === 1) {
          return Effect.fail(providerFailure('commons', ProviderNotConfigured.make()));
        }

        return Effect.succeed({
          candidates: eligible(1, 3),
          continuation: Option.none(),
        });
      });

      const openverse = yield* providerScripted('openverse', () => {
        return Effect.succeed({
          candidates: eligible(100, 3),
          continuation: Option.none(),
        });
      });

      const search = yield* searcherOver(4, commons.provider, openverse.provider);

      const first = yield* search(Option.none());
      const second = yield* search(Option.fromNullishOr(first.nextCursor));
      const shown = idsOf([...first.snapshots, ...second.snapshots]);

      assert.lengthOf(shown, 6);
      assert.lengthOf(Array.dedupe(shown), 6);
      assert.isUndefined(second.nextCursor);
    });
  });

  it.effect('stalls a new round in which a provider fails for a while, so a photograph two providers list is shown once when it answers again', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const shared = snapshotWith(7);

      const commons = yield* providerScripted('commons', (_search, call) => {
        if (call === 0) {
          return Effect.fail(providerFailure('commons', ProviderUnavailable.make()));
        }

        return Effect.succeed({
          candidates: [shared, snapshotWith(8)],
          continuation: Option.none(),
        });
      });

      const openverse = yield* providerScripted('openverse', () => {
        return Effect.succeed({
          candidates: [
            openverseSnapshotWith(9, {
              alsoFrom: [originOf(shared)],
            }),
          ],
          continuation: Option.none(),
        });
      });

      const search = yield* searcherOver(40, commons.provider, openverse.provider);

      const first = yield* search(Option.none());
      const second = yield* search(Option.fromNullishOr(first.nextCursor));

      const twin = Array.findFirst(second.snapshots, (snapshot) => {
        return snapshot.id === shared.id;
      });

      assert.deepStrictEqual([first.scan.stalled, idsOf(first.snapshots)], [true, []]);
      assert.deepStrictEqual(idsOf(second.snapshots), [shared.id, snapshotWith(8).id]);

      assert.deepStrictEqual(
        Option.map(twin, (snapshot) => {
          return snapshot.alsoFrom;
        }),
        Option.some([originOf(openverseSnapshotWith(9))]),
      );
    });
  });

  it.effect('reaches the end of a search whose provider is turned off, whatever the page size', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const commons = yield* providerByContinuation([eligible(1, 5), eligible(100, 5)]);

      const flickr = yield* providerScripted('flickr', () => {
        return Effect.fail(providerFailure('flickr', ProviderNotConfigured.make()));
      });

      const search = yield* searcherOver(3, commons.provider, flickr.provider);

      const pages = yield* walk(search, START);

      assert.isTrue(Option.isNone(pages.cursor));
      assert.lengthOf(pages.ids, 10);
      assert.lengthOf(Array.dedupe(pages.ids), 10);
    });
  });
});
