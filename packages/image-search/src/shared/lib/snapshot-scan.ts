import { Array, Function, Option, pipe, Predicate, Result } from 'effect';

import { positionAfterPage, type ProviderPosition } from '#src/shared/lib/search-position.ts';
import type { CaptureWindow } from '#src/shared/model/capture-window.ts';
import { type FilterRule, requireEligibleSnapshot } from '#src/shared/model/eligibility.ts';
import type { GeoBox } from '#src/shared/model/geography/geo-point.ts';
import type { SearchPosition } from '#src/shared/model/snapshot-cursor.ts';
import type { SnapshotProviderError } from '#src/shared/model/snapshot-failures.ts';
import type { SnapshotFilters } from '#src/shared/model/snapshot-filters.ts';
import { dedupeSnapshots, originKeyOf, withOriginsOf } from '#src/shared/model/snapshot-origins.ts';
import { type ProviderScan, ProviderStatusSchema } from '#src/shared/model/snapshot-page.ts';
import type { ProviderPage, SnapshotProviderPort } from '#src/shared/model/snapshot-provider.ts';
import type { Snapshot } from '#src/shared/model/snapshot.ts';

/**
 * How many eligible snapshots a page is filled up to before the search stops asking the providers.
 */
export const PAGE_TARGET = 40;

/**
 * How many requests one search makes of each provider at most.
 */
export const REQUEST_BUDGET = 4;

/**
 * What a search holds of one provider between two rounds: where its results continue and, once a request of it failed,
 * the failure, after which the search asks it no more.
 */
export interface Track {
  readonly failure: Option.Option<SnapshotProviderError>;
  readonly port: SnapshotProviderPort;
  readonly position: ProviderPosition;
}

/**
 * What a search holds between two rounds: the eligible snapshots so far, the candidates judged, the drops per rule, the
 * rounds and the requests made and every provider's track.
 */
export interface Scan {
  readonly candidates: number;
  readonly dropped: { readonly [Key in FilterRule]: number };
  readonly kept: readonly Snapshot[];
  readonly requests: number;
  readonly rounds: number;
  readonly tracks: readonly Track[];
}

/**
 * What a scan is run by: the filters, the words they make and the area they name (both built once and sent to every
 * provider), and the capture window.
 */
export interface Scope {
  readonly area: Option.Option<GeoBox>;
  readonly filters: SnapshotFilters;
  readonly query: string;
  readonly window: CaptureWindow;
}

/**
 * A provider's answer to one request of a round: the failure or the page.
 */
export interface Answer {
  readonly outcome: Result.Result<ProviderPage, SnapshotProviderError>;
  readonly port: SnapshotProviderPort;
}

/**
 * Whether the search still asks a provider: its results do not end and none of its requests failed.
 */
export const isActive = (track: Track) => {
  return track.position !== 'ended' && Option.isNone(track.failure);
};

/**
 * Whether the scan holds a page's worth of eligible snapshots.
 */
const isFull = (scan: Scan) => {
  return scan.kept.length >= PAGE_TARGET;
};

/**
 * Whether no provider is left to ask: every one's results end or its request failed.
 */
const isExhausted = (scan: Scan) => {
  return !Array.some(scan.tracks, isActive);
};

/**
 * Whether the request budget of each provider is spent.
 */
const isOutOfBudget = (scan: Scan) => {
  return scan.rounds >= REQUEST_BUDGET;
};

/**
 * Whether the scan stops after a round: it holds a page's worth, no provider is left to ask or the budget is spent.
 */
const isStopping = pipe(isFull, Predicate.or(isExhausted), Predicate.or(isOutOfBudget));

/**
 * Whether the scan stopped on the budget while a provider has more: not full and not exhausted, yet out of budget.
 */
export const isBudgetSpent = pipe(isOutOfBudget, Predicate.and(Predicate.not(isFull)), Predicate.and(Predicate.not(isExhausted)));

/**
 * Whether the scan has all it asks: it made a round and is stopping.
 */
export const isScanDone = (scan: Scan) => {
  return scan.rounds > 0 && isStopping(scan);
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
 * The kept snapshots with the origins of a later listing of one of them added to it.
 */
const keptWithOrigins = (kept: readonly Snapshot[], index: number, listing: Snapshot) => {
  return Array.map(kept, (snapshot, at) => {
    if (at !== index) {
      return snapshot;
    }

    return withOriginsOf(snapshot, listing);
  });
};

/**
 * Takes one candidate into the scan: a photograph a kept snapshot already shows adds its origins to that snapshot, and
 * any other is judged.
 */
const takeInto = (scope: Scope, scan: Scan, snapshot: Snapshot): Scan => {
  return Option.match(
    Array.findFirstIndex(scan.kept, (kept) => {
      return originKeyOf(kept) === originKeyOf(snapshot);
    }),
    {
      onNone: () => {
        return judgeInto(scope, scan, snapshot);
      },
      onSome: (index) => {
        return {
          ...scan,
          kept: keptWithOrigins(scan.kept, index, snapshot),
        };
      },
    },
  );
};

/**
 * The track after its answer to a round: its position moves to the page's continuation, or it holds the failure.
 */
export const settleTrack = (track: Track, answers: readonly Answer[]): Track => {
  return pipe(
    Array.findFirst(answers, (answer) => {
      return answer.port.name === track.port.name;
    }),
    Option.match({
      onNone: Function.constant(track),
      onSome: (answer) => {
        return Result.match(answer.outcome, {
          onFailure: (failure) => {
            return {
              ...track,
              failure: Option.some(failure),
            };
          },
          onSuccess: (page) => {
            return {
              ...track,
              position: positionAfterPage(page),
            };
          },
        });
      },
    }),
  );
};

/**
 * How many files the pages of a round's answers reported as unreadable.
 */
const unreadableIn = (pages: readonly ProviderPage[]) => {
  return Array.reduce(pages, 0, (count, page) => {
    return count + (page.unreadable ?? 0);
  });
};

/**
 * Takes a round's answers into the scan: the unreadable files of each page count as candidates dropped by the unreadable
 * rule, and the pages' candidates, listed once per photograph with the most trusted provider's record leading, are
 * judged.
 */
export const takeAnswers = (scope: Scope, scan: Scan, answers: readonly Answer[]): Scan => {
  const pages = Array.filterMap(answers, (answer) => {
    return answer.outcome;
  });

  const unreadable = unreadableIn(pages);

  const counted: Scan = {
    ...scan,
    candidates: scan.candidates + unreadable,
    dropped: {
      ...scan.dropped,
      unreadable: scan.dropped.unreadable + unreadable,
    },
    requests: scan.requests + answers.length,
    rounds: scan.rounds + 1,
    tracks: Array.map(scan.tracks, (track) => {
      return settleTrack(track, answers);
    }),
  };

  const candidates = Array.flatMap(pages, (page) => {
    return page.candidates;
  });

  return Array.reduce(dedupeSnapshots(candidates), counted, (current, snapshot) => {
    return takeInto(scope, current, snapshot);
  });
};

/**
 * How a provider answered the page.
 */
export const providerScanOf = (track: Track): ProviderScan => {
  return {
    provider: track.port.name,
    status: Option.match(track.failure, {
      onNone: () => {
        return ProviderStatusSchema.cases.Ok.make({});
      },
      onSome: (failure) => {
        return ProviderStatusSchema.cases.Failed.make({
          message: failure.message,
          reason: failure.reason,
        });
      },
    }),
  };
};

/**
 * A scan before its first round: every provider at the position the cursor holds for it, or at its start.
 */
export const firstScan = (providers: readonly SnapshotProviderPort[], position: SearchPosition): Scan => {
  return {
    candidates: 0,
    dropped: NO_DROPS,
    kept: [],
    requests: 0,
    rounds: 0,
    tracks: Array.map(providers, (port) => {
      return {
        failure: Option.none(),
        port,
        position: position[port.name] ?? 'start',
      };
    }),
  };
};
