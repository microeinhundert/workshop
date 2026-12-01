import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Function, Option, Ref } from 'effect';
import { TestClock } from 'effect/testing';

import { memoryProviderBlocks } from '#src/shared/lib/memory-provider-blocks.ts';
import { searchSnapshots } from '#src/shared/lib/snapshot-search.ts';
import { CaptureDateEvidence } from '#src/shared/model/capture-date.ts';
import { ProviderBlocks } from '#src/shared/model/provider-blocks.ts';
import { SnapshotCursorSchema } from '#src/shared/model/snapshot-cursor.ts';
import { ProviderNotConfigured, ProviderRateLimited, ProviderUnavailable, type SnapshotProviderFailureReason } from '#src/shared/model/snapshot-failures.ts';
import { originKeyOf, originOf } from '#src/shared/model/snapshot-origins.ts';
import { type SnapshotProviderPort, SnapshotProviders } from '#src/shared/model/snapshot-provider.ts';
import type { Snapshot } from '#src/shared/model/snapshot.ts';
import { START, walk } from '#tests/helpers/search-walk.ts';
import { eligible, FIRST_PAGE, idsOf, onTestDay, providerByContinuation, providerFailure, providerScripted } from '#tests/helpers/snapshot-providers.ts';
import { openverseSnapshotWith, snapshotWith } from '#tests/helpers/snapshots.ts';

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
 * A provider named so that holds the pages given, one for each of its requests that does not fail, and fails the requests
 * whose number the reason is given for.
 */
const failingAt = (name: 'commons' | 'flickr' | 'openverse', failingCalls: readonly number[], reason: SnapshotProviderFailureReason) => {
  return providerScripted(name, (_search, call) => {
    if (Array.contains(failingCalls, call)) {
      return Effect.fail(providerFailure(name, reason));
    }

    return Effect.succeed({
      candidates: eligible(100, 3),
      continuation: Option.none(),
    });
  });
};

/**
 * The origin key of every snapshot of the list.
 */
const keysOf = (snapshots: readonly Snapshot[]) => {
  return Array.map(snapshots, originKeyOf);
};

describe('Snapshot search when a provider of a round fails', () => {
  it.effect('takes the round from the providers that answered, and asks the provider that failed again later, so no photograph is skipped or shown twice', () => {
    return Effect.gen(function* () {
      yield* onTestDay;

      const commons = yield* providerScripted('commons', () => {
        return Effect.succeed({
          candidates: eligible(1, 5),
          continuation: Option.none(),
        });
      });

      const openverse = yield* failingAt('openverse', [1], ProviderUnavailable.make());
      const search = yield* searcherOver(3, commons.provider, openverse.provider);

      const first = yield* search(Option.none());
      const second = yield* search(Option.fromNullishOr(first.nextCursor));
      const third = yield* search(Option.fromNullishOr(second.nextCursor));
      const shown = idsOf([...first.snapshots, ...second.snapshots, ...third.snapshots]);

      assert.deepStrictEqual(idsOf(second.snapshots).length, 2);
      assert.lengthOf(shown, 8);
      assert.lengthOf(Array.dedupe(shown), 8);
      assert.isUndefined(third.nextCursor);
    });
  });

  it.effect('keeps the other providers’ results coming while one is rate-limited, asks it nothing during its wait and asks it again once it ends', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const commons = yield* providerByContinuation([eligible(1, 5), eligible(10, 5)]);

      const openverse = yield* failingAt(
        'openverse',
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
      const shown = idsOf([...first.snapshots, ...second.snapshots, ...third.snapshots, ...fourth.snapshots]);

      assert.deepStrictEqual([idsOf(second.snapshots).length, idsOf(third.snapshots).length, asked], [3, 3, 2]);
      assert.lengthOf(shown, 12);
      assert.lengthOf(Array.dedupe(shown), 12);
    });
  });

  it.effect('shows the other provider’s results when Commons is down for a round, and Commons’ on a later page, a photograph both list at most twice under one origin key', () => {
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
              captureDate: CaptureDateEvidence.cases.Known.make({
                date: '2025-01-01',
                precision: 'day',
                source: 'description',
              }),
            }),
            openverseSnapshotWith(10, {
              captureDate: CaptureDateEvidence.cases.Known.make({
                date: '2025-01-01',
                precision: 'day',
                source: 'description',
              }),
            }),
          ],
          continuation: Option.none(),
        });
      });

      const search = yield* searcherOver(40, commons.provider, openverse.provider);

      const first = yield* search(Option.none());
      const second = yield* search(Option.fromNullishOr(first.nextCursor));
      const everything = [...first.snapshots, ...second.snapshots];

      const ofShared = Array.filter(keysOf(everything), (key) => {
        return key === shared.id;
      });

      assert.lengthOf(first.snapshots, 2);
      assert.deepStrictEqual(idsOf(second.snapshots), [shared.id, snapshotWith(8).id]);
      assert.deepStrictEqual(ofShared, [shared.id, shared.id]);
      assert.isUndefined(second.nextCursor);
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

      const flickr = yield* failingAt('flickr', [1], ProviderNotConfigured.make());
      const search = yield* searcherOver(3, commons.provider, flickr.provider);

      const first = yield* search(Option.none());
      const second = yield* search(Option.fromNullishOr(first.nextCursor));

      assert.deepStrictEqual([idsOf(second.snapshots).length, second.nextCursor], [3, undefined]);
    });
  });

  it.effect('leaves out of a resumed round what was shown by its key, so no photograph is skipped when a member of the round fails for good', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const commons = yield* failingAt('commons', [1], ProviderNotConfigured.make());

      const openverse = yield* providerScripted('openverse', () => {
        return Effect.succeed({
          candidates: eligible(200, 3),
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
