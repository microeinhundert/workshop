import { assert, describe, it } from '@effect/vitest';
import { Array, DateTime, Effect, Option, pipe, Predicate, Ref, String } from 'effect';
import { TestClock } from 'effect/testing';

import { searchSnapshots } from '#src/shared/lib/snapshot-search.ts';
import { CaptureDateEvidence } from '#src/shared/model/capture-date.ts';
import { SnapshotCursorSchema } from '#src/shared/model/snapshot-cursor.ts';
import { SnapshotIdSchema } from '#src/shared/model/snapshot-id.ts';
import { type ProviderContinuation, type ProviderSearch, SnapshotProvider } from '#src/shared/model/snapshot-provider.ts';
import { type Snapshot, SnapshotSchema } from '#src/shared/model/snapshot.ts';

/**
 * A Commons snapshot whose description states it was taken on a day.
 */
const takenOn = (pageId: number, date: string): Snapshot => {
  return SnapshotSchema.make({
    captureDate: CaptureDateEvidence.cases.Known.make({
      date,
      precision: 'day',
      source: 'description',
    }),
    id: SnapshotIdSchema.make(`commons:${pageId}`),
    original: {
      height: 3000,
      mediaType: 'image/jpeg',
      width: 4000,
    },
    provider: 'commons',
    sourceUrl: `https://commons.wikimedia.org/wiki/File:${pageId}.jpg`,
    thumbnail: {
      height: 480,
      url: `https://upload.wikimedia.org/${pageId}.jpg`,
      width: 640,
    },
    title: `Photo ${pageId}`,
  });
};

/**
 * A provider that answers every search with the same candidates and continuation, and records the searches it got.
 */
const providerAnswering = Effect.fnUntraced(function* (candidates: readonly Snapshot[], continuation: Option.Option<ProviderContinuation>) {
  const searches = yield* Ref.make<readonly ProviderSearch[]>([]);

  const provider = SnapshotProvider.of({
    name: 'commons',
    search: (search) => {
      return Ref.update(searches, Array.append(search)).pipe(
        Effect.as({
          candidates,
          continuation,
        }),
      );
    },
  });

  return {
    provider,
    searches,
  };
});

/**
 * The continuation Commons gives after a first page of fifty files.
 */
const AFTER_FIRST_PAGE: ProviderContinuation = {
  continue: 'gsroffset||',
  gsroffset: '50',
};

/**
 * The ids of a page's snapshots.
 */
const idsOf = (snapshots: readonly Snapshot[]) => {
  return Array.map(snapshots, (snapshot) => {
    return snapshot.id;
  });
};

/**
 * Sets the test clock to 28 November 2026 in Berlin.
 */
const onTestDay = DateTime.makeUnsafe('2026-11-28T10:00:00Z').pipe(DateTime.toEpochMillis, TestClock.setTime);

describe('Snapshot search', () => {
  it.effect('keeps only the snapshots captured inside the five-year window', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const provider = yield* providerAnswering([takenOn(1, '2021-11-27'), takenOn(2, '2021-11-28'), takenOn(3, '2026-11-29')], Option.none());

      const page = yield* searchSnapshots({}).pipe(Effect.provideService(SnapshotProvider, provider.provider));

      assert.deepStrictEqual(idsOf(page.snapshots), ['commons:2']);
    });
  });

  it.effect('continues where the cursor of the last page left off', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const provider = yield* providerAnswering([], Option.some(AFTER_FIRST_PAGE));

      const first = yield* searchSnapshots({}).pipe(Effect.provideService(SnapshotProvider, provider.provider));
      const cursor = yield* Effect.fromOption(Option.fromUndefinedOr(first.nextCursor));

      yield* searchSnapshots({
        cursor,
      }).pipe(Effect.provideService(SnapshotProvider, provider.provider));

      const searches = yield* Ref.get(provider.searches);

      assert.deepStrictEqual(
        Array.map(searches, (search) => {
          return search.continuation;
        }),
        [Option.none(), Option.some(AFTER_FIRST_PAGE)],
      );
    });
  });

  it.effect('ends with no cursor once the provider has no more', () => {
    return Effect.gen(function* () {
      yield* onTestDay;
      const provider = yield* providerAnswering([], Option.none());

      const page = yield* searchSnapshots({}).pipe(Effect.provideService(SnapshotProvider, provider.provider));

      assert.isUndefined(page.nextCursor);
    });
  });

  it.effect('refuses a cursor the finder did not issue', () => {
    return Effect.gen(function* () {
      const provider = yield* providerAnswering([], Option.none());

      const failure = yield* searchSnapshots({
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

      const failure = yield* searchSnapshots({}).pipe(Effect.provideService(SnapshotProvider, provider.provider), Effect.flip);

      assert.isTrue(Predicate.isTagged(failure, 'SnapshotProviderError'));
      assert.strictEqual(Predicate.isTagged(failure, 'SnapshotProviderError') ? failure.reason._tag : '', 'ProviderResponseInvalid');
    });
  });
});
