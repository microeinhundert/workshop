import { Array, Option, pipe, Predicate, Result } from 'effect';

import type { ProviderPosition } from '#src/shared/lib/search-position.ts';
import type { CaptureWindow } from '#src/shared/model/capture-window.ts';
import { type FilterRule, requireEligibleSnapshot } from '#src/shared/model/eligibility.ts';
import type { ResumedRound, SearchPosition } from '#src/shared/model/snapshot-cursor.ts';
import type { SnapshotProviderError } from '#src/shared/model/snapshot-failures.ts';
import type { SnapshotFilters } from '#src/shared/model/snapshot-filters.ts';
import type { SnapshotId, SnapshotProviderName } from '#src/shared/model/snapshot-id.ts';
import { originKeyOf, withOriginsOf } from '#src/shared/model/snapshot-origins.ts';
import { type ProviderScan, ProviderStatusSchema } from '#src/shared/model/snapshot-page.ts';
import type { ProviderPage, SnapshotProviderPort } from '#src/shared/model/snapshot-provider.ts';
import type { Snapshot } from '#src/shared/model/snapshot.ts';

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
 * What a search holds between two rounds: the eligible snapshots so far and how many a page holds at most, the candidates
 * judged, the drops per rule, the rounds and the requests made, the round a resumed scan asks again (`round`, the providers
 * whose pages formed it, none when the scan starts a new one) with the origin keys of the photographs of it already shown (`shown`),
 * whether that round could not be asked as it was (`stalled`: a provider of it did not answer, so nothing of it is taken) and
 * every provider's track.
 */
export interface Scan {
  readonly candidates: number;
  readonly dropped: { readonly [Key in FilterRule]: number };
  readonly kept: readonly Snapshot[];
  readonly pageSize: number;
  readonly requests: number;
  readonly round: readonly SnapshotProviderName[];
  readonly rounds: number;
  readonly shown: readonly SnapshotId[];
  readonly stalled: boolean;
  readonly tracks: readonly Track[];
}

/**
 * What a scan is run by: the filters, the words they make (built once and sent to every
 * provider), and the capture window.
 */
export interface ScanScope {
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
export const isFull = (scan: Scan) => {
  return scan.kept.length >= scan.pageSize;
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
 * Whether the scan could not take a round, because a provider that formed it was unavailable or rate-limited, so the scan
 * ends with the snapshots of the rounds it finished before.
 */
const isStalled = (scan: Scan) => {
  return scan.stalled;
};

/**
 * Whether a failure passes with time: the provider is unavailable or asked to slow down (a provider held to an earlier
 * wait is rate-limited too). Any other, such as a provider turned off or one whose answer cannot be read, does not.
 */
export const isTransientFailure = (failure: SnapshotProviderError) => {
  return Predicate.isTagged(failure.reason, 'ProviderUnavailable') || Predicate.isTagged(failure.reason, 'ProviderRateLimited');
};

/**
 * Where a provider's results continue as the cursor holds them: a provider that failed for a reason that does not pass is
 * ended, so a search that goes on without it can reach its end; any other stays where its track is, so the next page asks it
 * again from there.
 */
export const cursorPositionOf = (track: Track): ProviderPosition => {
  if (Option.exists(track.failure, Predicate.not(isTransientFailure))) {
    return 'ended';
  }

  return track.position;
};

/**
 * Whether a track is asked in the next round: it is still active and, while the scan resumes a round, one of the providers
 * that formed it.
 */
export const isAsked = (scan: Scan, track: Track) => {
  if (!isActive(track)) {
    return false;
  }

  return Array.isReadonlyArrayEmpty(scan.round) || Array.contains(scan.round, track.port.name);
};

/**
 * Whether the scan stops after a round: it holds a page's worth, no provider is left to ask, the budget is spent or the
 * round stalled.
 */
const isStopping = pipe(isFull, Predicate.or(isExhausted), Predicate.or(isOutOfBudget), Predicate.or(isStalled));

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
const judgeInto = (scope: ScanScope, scan: Scan, snapshot: Snapshot): Scan => {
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
export const takeInto = (scope: ScanScope, scan: Scan, snapshot: Snapshot): Scan => {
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
 * How a scan is sized: how many snapshots its page holds at most, and the round it resumes, none when `resumed` holds no
 * providers.
 */
export interface ScanSizes {
  readonly pageSize: number;
  readonly resumed: ResumedRound;
}

/**
 * A scan before its first round: every provider at the position the cursor holds for it, or at its start.
 */
export const firstScan = (providers: readonly SnapshotProviderPort[], position: SearchPosition, sizes: ScanSizes): Scan => {
  return {
    candidates: 0,
    dropped: NO_DROPS,
    kept: [],
    pageSize: sizes.pageSize,
    requests: 0,
    round: sizes.resumed.providers,
    rounds: 0,
    shown: sizes.resumed.shown,
    stalled: false,
    tracks: Array.map(providers, (port) => {
      return {
        failure: Option.none(),
        port,
        position: position[port.name] ?? 'start',
      };
    }),
  };
};
