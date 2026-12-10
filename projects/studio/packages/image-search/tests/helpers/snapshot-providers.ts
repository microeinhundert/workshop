import { Array, DateTime, Effect, flow, Function, Number, Option, Record, Ref, Tuple } from 'effect';
import { TestClock } from 'effect/testing';

import { memoryProviderBlocks } from '#src/shared/lib/memory-provider-blocks.ts';
import { CaptureDateEvidence } from '#src/shared/model/capture-date.ts';
import { ProviderBlocks } from '#src/shared/model/provider-blocks.ts';
import { SnapshotNotFoundError, SnapshotProviderError, type SnapshotProviderFailureReason } from '#src/shared/model/snapshot-failures.ts';
import { DEFAULT_SNAPSHOT_FILTERS } from '#src/shared/model/snapshot-filters.ts';
import type { SnapshotId, SnapshotProviderName } from '#src/shared/model/snapshot-id.ts';
import { type ProviderContinuation, type ProviderPage, type ProviderSearch, type SnapshotProviderPort, SnapshotProviders } from '#src/shared/model/snapshot-provider.ts';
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
export const holdingNone = (name: SnapshotProviderName) => {
  return (id: SnapshotId) => {
    return Effect.fail(
      SnapshotNotFoundError.make({
        id,
        message: `${name} holds no photograph`,
      }),
    );
  };
};

/**
 * What a provider that answers every search the same way may differ in: its name, and the count of unreadable files.
 */
interface AnsweringOptions {
  readonly name?: SnapshotProviderName;
  readonly unreadable?: number;
}

/**
 * A provider that answers every search with the same candidates, continuation and count of unreadable files, and
 * records the searches it got.
 */
export const providerAnswering = Effect.fnUntraced(function* (candidates: readonly Snapshot[], continuation: Option.Option<ProviderContinuation>, options: AnsweringOptions = {}) {
  const searches = yield* Ref.make<readonly ProviderSearch[]>([]);

  const provider: SnapshotProviderPort = {
    detail: holdingNone(options.name ?? 'commons'),
    name: options.name ?? 'commons',
    search: (search) => {
      return Ref.update(searches, Array.append(search)).pipe(
        Effect.as({
          candidates,
          continuation,
          unreadable: options.unreadable ?? 0,
        }),
      );
    },
  };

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

  const provider: SnapshotProviderPort = {
    detail: holdingNone('commons'),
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
  };

  return {
    provider,
    searches,
  };
});

/**
 * The index of the page a search asks for: the first without a continuation, else the one its offset names.
 */
const pageIndexOf = (search: ProviderSearch) => {
  return Option.flatMap(search.continuation, (continuation) => {
    return Record.get(continuation, 'gsroffset').pipe(
      Option.flatMap(Number.parse),
      Option.map((offset) => {
        return offset / 50;
      }),
    );
  }).pipe(Option.getOrElse(Function.constant(0)));
};

/**
 * The continuation after the page of an index, or none after the last of the pages.
 */
const continuationAfter = (index: number, count: number) => {
  if (index + 1 >= count) {
    return Option.none();
  }

  return Option.some({
    continue: 'gsroffset||',
    gsroffset: `${(index + 1) * 50}`,
  });
};

/**
 * A provider that answers each search with the page its continuation names, whenever it is asked: the first page
 * without a continuation, and the page after each other one, and records the searches it got.
 */
export const providerByContinuation = Effect.fnUntraced(function* (pages: readonly (readonly Snapshot[])[]) {
  const searches = yield* Ref.make<readonly ProviderSearch[]>([]);

  const provider: SnapshotProviderPort = {
    detail: holdingNone('commons'),
    name: 'commons',
    search: (search) => {
      const index = pageIndexOf(search);

      return Ref.update(searches, Array.append(search)).pipe(
        Effect.as({
          candidates: pages[index] ?? [],
          continuation: continuationAfter(index, pages.length),
        }),
      );
    },
  };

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

/**
 * A provider that answers its numbered search (from 0) with what the script says, and records the searches it got.
 */
export const providerScripted = Effect.fnUntraced(function* (name: SnapshotProviderName, script: (search: ProviderSearch, call: number) => Effect.Effect<ProviderPage, SnapshotProviderError>) {
  const searches = yield* Ref.make<readonly ProviderSearch[]>([]);

  const provider: SnapshotProviderPort = {
    detail: holdingNone(name),
    name,
    search: Effect.fnUntraced(function* (search) {
      const call = yield* Ref.modify(searches, (seen) => {
        return Tuple.make(seen.length, Array.append(seen, search));
      });

      return yield* script(search, call);
    }),
  };

  return {
    provider,
    searches,
  };
});

/**
 * A provider failure of a provider.
 */
export const providerFailure = (provider: SnapshotProviderName, reason: SnapshotProviderFailureReason) => {
  return SnapshotProviderError.make({
    message: `${provider} failed`,
    provider,
    reason,
  });
};

/**
 * Provides the providers a search asks, in the order their results lead, and provider blocks of their own that start
 * empty.
 */
export const withProviders = (...providers: readonly SnapshotProviderPort[]) => {
  return flow(
    Effect.provideService(
      SnapshotProviders,
      SnapshotProviders.of({
        providers,
      }),
    ),
    Effect.provideServiceEffect(ProviderBlocks, memoryProviderBlocks),
  );
};

/**
 * A provider that fails its first search with a reason and answers every later one with an empty last page.
 */
export const providerFailingOnce = (name: SnapshotProviderName, reason: SnapshotProviderFailureReason) => {
  return providerScripted(name, (_search, call) => {
    if (call === 0) {
      return Effect.fail(providerFailure(name, reason));
    }

    return Effect.succeed({
      candidates: [],
      continuation: Option.none(),
    });
  });
};
