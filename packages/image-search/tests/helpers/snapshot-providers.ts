import { Array, DateTime, Effect, Option, Ref } from 'effect';
import { TestClock } from 'effect/testing';

import { CaptureDateEvidence } from '#src/shared/model/capture-date.ts';
import { SnapshotNotFoundError } from '#src/shared/model/snapshot-failures.ts';
import { DEFAULT_SNAPSHOT_FILTERS } from '#src/shared/model/snapshot-filters.ts';
import type { SnapshotId } from '#src/shared/model/snapshot-id.ts';
import { type ProviderContinuation, type ProviderSearch, SnapshotProvider } from '#src/shared/model/snapshot-provider.ts';
import type { Snapshot } from '#src/shared/model/snapshot.ts';
import { snapshotWith } from '#tests/helpers/snapshots.ts';

/**
 * A Commons snapshot whose description states it was taken on a day.
 */
export const takenOn = (pageId: number, date: string): Snapshot => {
  return snapshotWith(pageId, {
    captureDate: CaptureDateEvidence.cases.Known.make({
      date,
      precision: 'day',
      source: 'description',
    }),
  });
};

/**
 * The detail of a provider that holds no photograph: it fails not found for every id.
 */
const holdingNone = (id: SnapshotId) => {
  return Effect.fail(
    SnapshotNotFoundError.make({
      id,
      message: 'The provider holds no photograph',
    }),
  );
};

/**
 * A provider that answers every search with the same candidates, continuation and count of unreadable files, and records the searches it got.
 */
export const providerAnswering = Effect.fnUntraced(function* (candidates: readonly Snapshot[], continuation: Option.Option<ProviderContinuation>, unreadable?: number) {
  const searches = yield* Ref.make<readonly ProviderSearch[]>([]);

  const provider = SnapshotProvider.of({
    detail: holdingNone,
    name: 'commons',
    search: (search) => {
      return Ref.update(searches, Array.append(search)).pipe(
        Effect.as({
          candidates,
          continuation,
          unreadable: unreadable ?? 0,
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
export const AFTER_FIRST_PAGE: ProviderContinuation = {
  continue: 'gsroffset||',
  gsroffset: '50',
};

/**
 * The ids of a page's snapshots.
 */
export const idsOf = (snapshots: readonly Snapshot[]) => {
  return Array.map(snapshots, (snapshot) => {
    return snapshot.id;
  });
};

/**
 * A search from the first page under the default filters.
 */
export const FIRST_PAGE = {
  filters: DEFAULT_SNAPSHOT_FILTERS,
};

/**
 * A provider that answers each search with the next of the pages, in order, each continuing after the last until the
 * pages end, and records the searches it got.
 */
export const providerPaging = Effect.fnUntraced(function* (pages: readonly (readonly Snapshot[])[]) {
  const searches = yield* Ref.make<readonly ProviderSearch[]>([]);

  const provider = SnapshotProvider.of({
    detail: holdingNone,
    name: 'commons',
    search: (search) => {
      return Ref.modify(searches, (seen) => {
        const index = seen.length;

        return [
          {
            candidates: pages[index] ?? [],
            continuation:
              index + 1 < pages.length
                ? Option.some({
                    continue: 'gsroffset||',
                    gsroffset: `${(index + 1) * 50}`,
                  })
                : Option.none(),
          },
          Array.append(seen, search),
        ];
      });
    },
  });

  return {
    provider,
    searches,
  };
});

/**
 * Snapshots numbered from a first page id, all captured inside the window.
 */
export const eligible = (first: number, count: number) => {
  return Array.makeBy(count, (offset) => {
    return takenOn(first + offset, '2025-01-01');
  });
};

/**
 * Sets the test clock to 28 November 2026 in Berlin.
 */
export const onTestDay = DateTime.makeUnsafe('2026-11-28T10:00:00Z').pipe(DateTime.toEpochMillis, TestClock.setTime);
