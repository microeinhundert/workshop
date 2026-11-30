import { Array, DateTime, Effect, Option, pipe, Predicate, Result, Schema } from 'effect';

import { type CaptureWindow, captureWindowAt } from '#src/shared/model/capture-window.ts';
import { type FilterRule, rankSnapshots, requireEligibleSnapshot } from '#src/shared/model/eligibility.ts';
import { searchAreaOf } from '#src/shared/model/location-filter.ts';
import { searchQueryOf } from '#src/shared/model/search-query.ts';
import { CursorPositionSchema } from '#src/shared/model/snapshot-cursor.ts';
import { ProviderResponseInvalid, SnapshotCursorError, SnapshotProviderError } from '#src/shared/model/snapshot-failures.ts';
import type { SnapshotFilters } from '#src/shared/model/snapshot-filters.ts';
import { SnapshotPageSchema, type SnapshotSearchStart } from '#src/shared/model/snapshot-page.ts';
import { type ProviderContinuation, SnapshotProvider, type SnapshotProviderPort } from '#src/shared/model/snapshot-provider.ts';
import type { Snapshot } from '#src/shared/model/snapshot.ts';

/**
 * Decodes a cursor into where the search continues.
 */
const decodeCursor = Schema.decodeEffect(CursorPositionSchema);

/**
 * Encodes where the search continues as the cursor of the next page. The provider's continuation arrives as it gave
 * it, so encoding checks it against what a cursor may hold.
 */
const encodeCursor = Schema.encodeUnknownEffect(CursorPositionSchema);

/**
 * Where the provider's results continue after the cursor, or none for the first page; a cursor the finder did not
 * issue fails.
 */
const continuationAfter = (start: SnapshotSearchStart) => {
  return Option.match(Option.fromUndefinedOr(start.cursor), {
    onNone: () => {
      return Effect.succeedNone;
    },
    onSome: (cursor) => {
      return decodeCursor(cursor).pipe(
        Effect.mapBoth({
          onFailure: (cause) => {
            return SnapshotCursorError.make({
              cause,
              message: 'This search cursor was not issued by the Snapshot Finder; start the search again',
            });
          },
          onSuccess: (position) => {
            return Option.some(position.commons);
          },
        }),
      );
    },
  });
};

/**
 * The cursor of the page after the provider's, as a field of the page, or no field once its results end. A
 * continuation that does not fit a cursor (past its longest length, or not what the provider continues with) fails
 * as an invalid response of the provider.
 */
const nextCursorField = (provider: SnapshotProviderPort, continuation: Option.Option<ProviderContinuation>) => {
  return Option.match(continuation, {
    onNone: () => {
      return Effect.succeed({});
    },
    onSome: (commons) => {
      return encodeCursor({
        commons,
      }).pipe(
        Effect.mapBoth({
          onFailure: (cause) => {
            return SnapshotProviderError.make({
              cause,
              message: `The continuation of ${provider.name} does not fit a search cursor`,
              provider: provider.name,
              reason: ProviderResponseInvalid.make(),
            });
          },
          onSuccess: (nextCursor) => {
            return {
              nextCursor,
            };
          },
        }),
      );
    },
  });
};

/**
 * How many eligible snapshots a page is filled up to before the search stops asking the provider.
 */
export const PAGE_TARGET = 40;

/**
 * How many requests one search makes at most.
 */
export const REQUEST_BUDGET = 4;

/**
 * What a search holds between two requests: the eligible snapshots so far, the candidates judged, the drops per rule,
 * the requests made and where the provider's results continue.
 */
interface Scan {
  readonly candidates: number;
  readonly continuation: Option.Option<ProviderContinuation>;
  readonly dropped: { readonly [Key in FilterRule]: number };
  readonly kept: readonly Snapshot[];
  readonly requests: number;
}

/**
 * What a scan is run by: the provider, the filters, the words it searches for and the capture window.
 */
interface Scope {
  readonly filters: SnapshotFilters;
  readonly provider: SnapshotProviderPort;
  readonly query: string;
  readonly window: CaptureWindow;
}

/**
 * Whether the scan holds a page's worth of eligible snapshots.
 */
const isFull = (scan: Scan) => {
  return scan.kept.length >= PAGE_TARGET;
};

/**
 * Whether the provider's results end.
 */
const isEnded = (scan: Scan) => {
  return Option.isNone(scan.continuation);
};

/**
 * Whether the request budget is spent.
 */
const isOutOfBudget = (scan: Scan) => {
  return scan.requests >= REQUEST_BUDGET;
};

/**
 * Whether the scan stops after a request: it holds a page's worth, the provider's results end or the budget is spent.
 */
const isStopping = pipe(isFull, Predicate.or(isEnded), Predicate.or(isOutOfBudget));

/**
 * Whether the scan stopped on the budget while the provider has more: not full and not ended, yet out of budget.
 */
const isBudgetSpent = pipe(isOutOfBudget, Predicate.and(Predicate.not(isFull)), Predicate.and(Predicate.not(isEnded)));

/**
 * Whether the scan has all it asks: it made a request and is stopping.
 */
const isScanDone = (scan: Scan) => {
  return scan.requests > 0 && isStopping(scan);
};

/**
 * Every rule with no drop yet.
 */
const NO_DROPS: { readonly [Key in FilterRule]: number } = {
  aspect: 0,
  authenticity: 0,
  camera: 0,
  'capture-date': 0,
  licence: 0,
  location: 0,
  orientation: 0,
  resolution: 0,
  setting: 0,
  unreadable: 0,
};

/**
 * Judges one snapshot into the scan: it joins the kept ones when it passes, or counts against the rule that dropped it.
 */
const judgeInto = (scope: Scope, scan: Scan, snapshot: Snapshot): Scan => {
  return Result.match(requireEligibleSnapshot(snapshot, scope.filters, scope.window), {
    onFailure: (rule) => {
      return {
        ...scan,
        candidates: scan.candidates + 1,
        dropped: {
          ...scan.dropped,
          [rule]: scan.dropped[rule] + 1,
        },
      };
    },
    onSuccess: (kept) => {
      return {
        ...scan,
        candidates: scan.candidates + 1,
        kept: Array.append(scan.kept, kept),
      };
    },
  });
};

/**
 * Requests provider pages, each continuing the last, until the scan is done.
 */
const scanProvider: (scope: Scope, scan: Scan) => Effect.Effect<Scan, SnapshotProviderError> = Effect.fnUntraced(function* (scope: Scope, scan: Scan) {
  if (isScanDone(scan)) {
    return scan;
  }

  const page = yield* scope.provider.search({
    area: searchAreaOf(scope.filters),
    continuation: scan.continuation,
    query: scope.query,
  });

  const unreadable = page.unreadable ?? 0;

  const judged = Array.reduce(
    page.candidates,
    {
      ...scan,
      candidates: scan.candidates + unreadable,
      dropped: {
        ...scan.dropped,
        unreadable: scan.dropped.unreadable + unreadable,
      },
    },
    (current, snapshot) => {
      return judgeInto(scope, current, snapshot);
    },
  );

  return yield* scanProvider(scope, {
    ...judged,
    continuation: page.continuation,
    requests: scan.requests + 1,
  });
});

/**
 * What the search of a start runs by: its filters and the words they make, on the provider, in the window of today.
 */
const scopeOf = (start: SnapshotSearchStart, provider: SnapshotProviderPort, now: DateTime.DateTime): Scope => {
  return {
    filters: start.filters,
    provider,
    query: searchQueryOf(start.filters),
    window: captureWindowAt(now),
  };
};

/**
 * One page of the gallery's search: provider pages requested, each continuing the last, until the page holds
 * {@link PAGE_TARGET} snapshots that pass the filters, the provider's results end or {@link REQUEST_BUDGET} requests
 * are made; the passing snapshots ranked, what the scan judged and dropped, and the cursor of the page after the last
 * one fetched. The capture date always passes the strict rule for the rolling five-year window on today's date in
 * Berlin.
 */
export const searchSnapshots = Effect.fn('SnapshotSearch.searchSnapshots')(function* (start: SnapshotSearchStart) {
  const snapshotProvider = yield* SnapshotProvider;
  const continuation = yield* continuationAfter(start);
  const now = yield* DateTime.now;

  const scan = yield* scanProvider(scopeOf(start, snapshotProvider, now), {
    candidates: 0,
    continuation,
    dropped: NO_DROPS,
    kept: [],
    requests: 0,
  });

  const cursor = yield* nextCursorField(snapshotProvider, scan.continuation);

  return SnapshotPageSchema.make({
    ...cursor,
    scan: {
      candidates: scan.candidates,
      dropped: scan.dropped,
      isBudgetSpent: isBudgetSpent(scan),
      requests: scan.requests,
    },
    snapshots: rankSnapshots(scan.kept),
  });
});
