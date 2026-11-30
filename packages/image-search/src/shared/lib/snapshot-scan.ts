import { Array, Option, pipe, Predicate, Result, Tuple } from 'effect';

import { positionAfterPage, type ProviderPosition } from '#src/shared/lib/search-position.ts';
import type { CaptureWindow } from '#src/shared/model/capture-window.ts';
import { type FilterRule, requireEligibleSnapshot } from '#src/shared/model/eligibility.ts';
import type { SearchPosition } from '#src/shared/model/snapshot-cursor.ts';
import type { SnapshotProviderError } from '#src/shared/model/snapshot-failures.ts';
import type { SnapshotFilters } from '#src/shared/model/snapshot-filters.ts';
import { originKeyOf, withOriginsOf } from '#src/shared/model/snapshot-origins.ts';
import { type ProviderScan, ProviderStatusSchema } from '#src/shared/model/snapshot-page.ts';
import type { ProviderPage, SnapshotProviderPort } from '#src/shared/model/snapshot-provider.ts';
import type { Snapshot } from '#src/shared/model/snapshot.ts';

/**
 * How many requests one search makes of each provider at most.
 */
export const REQUEST_BUDGET = 4;

/**
 * What a search holds of one provider between two rounds: where its results continue, how many candidates of the page that
 * position asks for the search showed already (the page is asked again when the search stopped inside it, and those
 * candidates are passed over) and, once a request of it failed, the failure, after which the search asks it no more.
 */
export interface Track {
  readonly failure: Option.Option<SnapshotProviderError>;
  readonly port: SnapshotProviderPort;
  readonly position: ProviderPosition;
  readonly skip: number;
}

/**
 * What a search holds between two rounds: the eligible snapshots so far and how many a page holds at most, the candidates
 * judged, the drops per rule, the rounds and the requests made and every provider's track.
 */
export interface Scan {
  readonly candidates: number;
  readonly dropped: { readonly [Key in FilterRule]: number };
  readonly kept: readonly Snapshot[];
  readonly pageSize: number;
  readonly requests: number;
  readonly rounds: number;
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
const isFull = (scan: Scan) => {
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
const takeInto = (scope: ScanScope, scan: Scan, snapshot: Snapshot): Scan => {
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
 * The scan with the track after the ones it holds.
 */
const withTrack = (scan: Scan, track: Track): Scan => {
  return {
    ...scan,
    tracks: Array.append(scan.tracks, track),
  };
};

/**
 * Judges the candidates of a page into the scan in order, each until the scan is full; the scan and how many candidates
 * were taken.
 */
const takeCandidates = (scope: ScanScope, scan: Scan, candidates: readonly Snapshot[]) => {
  const none: readonly [Scan, number] = Tuple.make(scan, 0);

  return Array.reduce(candidates, none, ([current, taken], snapshot) => {
    if (isFull(current)) {
      return Tuple.make(current, taken);
    }

    return Tuple.make(takeInto(scope, current, snapshot), taken + 1);
  });
};

/**
 * A provider's track and the page it answered.
 */
interface PageOfTrack {
  readonly page: ProviderPage;
  readonly track: Track;
}

/**
 * A provider's track and the answers of a round.
 */
interface TrackAnswers {
  readonly answers: readonly Answer[];
  readonly track: Track;
}

/**
 * Takes a provider's page into the scan: its candidates after those shown already are judged until the scan is full. A
 * page the scan ends inside stays where it is, with the candidates shown so far to pass over when it is asked again; a page
 * taken whole moves the provider on to its continuation, and its unreadable files count as candidates dropped by the
 * unreadable rule.
 */
const takePage = (scope: ScanScope, scan: Scan, { page, track }: PageOfTrack): Scan => {
  const candidates = Array.drop(page.candidates, track.skip);
  const [judged, taken] = takeCandidates(scope, scan, candidates);

  if (taken < candidates.length) {
    return withTrack(judged, {
      ...track,
      skip: track.skip + taken,
    });
  }

  const unreadable = page.unreadable ?? 0;

  return withTrack(
    {
      ...judged,
      candidates: judged.candidates + unreadable,
      dropped: {
        ...judged.dropped,
        unreadable: judged.dropped.unreadable + unreadable,
      },
    },
    {
      ...track,
      position: positionAfterPage(page),
      skip: 0,
    },
  );
};

/**
 * Takes one provider's answer to a round into the scan: a provider that was not asked stays as it is, a failure is held by
 * the track, and a page is taken.
 */
const takeAnswer = (scope: ScanScope, scan: Scan, { answers, track }: TrackAnswers): Scan => {
  return pipe(
    Array.findFirst(answers, (answer) => {
      return answer.port.name === track.port.name;
    }),
    Option.match({
      onNone: () => {
        return withTrack(scan, track);
      },
      onSome: (answer) => {
        return Result.match(answer.outcome, {
          onFailure: (failure) => {
            return withTrack(scan, {
              ...track,
              failure: Option.some(failure),
            });
          },
          onSuccess: (page) => {
            return takePage(scope, scan, {
              page,
              track,
            });
          },
        });
      },
    }),
  );
};

/**
 * Takes a round's answers into the scan, provider by provider in the order they lead, so that the scan ends right after
 * the last candidate of a page it shows: the candidates of each page are judged in order until the scan holds its page
 * size, and a photograph an earlier provider listed gains the origins of the later listing.
 */
export const takeAnswers = (scope: ScanScope, scan: Scan, answers: readonly Answer[]): Scan => {
  const counted: Scan = {
    ...scan,
    requests: scan.requests + answers.length,
    rounds: scan.rounds + 1,
    tracks: [],
  };

  return Array.reduce(scan.tracks, counted, (current, track) => {
    return takeAnswer(scope, current, {
      answers,
      track,
    });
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
export const firstScan = (providers: readonly SnapshotProviderPort[], position: SearchPosition, pageSize: number): Scan => {
  return {
    candidates: 0,
    dropped: NO_DROPS,
    kept: [],
    pageSize,
    requests: 0,
    rounds: 0,
    tracks: Array.map(providers, (port) => {
      return {
        failure: Option.none(),
        port,
        position: position[port.name] ?? 'start',
        skip: position.skipped?.[port.name] ?? 0,
      };
    }),
  };
};
