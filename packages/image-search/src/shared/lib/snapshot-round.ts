import { Array, Function, Option, pipe, Result, Tuple } from 'effect';

import { positionAfterPage } from '#src/shared/lib/search-position.ts';
import { type Answer, isFull, isTransientFailure, type Scan, type ScanScope, takeInto, type Track } from '#src/shared/lib/snapshot-scan.ts';
import type { SnapshotId } from '#src/shared/model/snapshot-id.ts';
import { dedupeSnapshots, originKeyOf } from '#src/shared/model/snapshot-origins.ts';
import type { ProviderPage, SnapshotProviderPort } from '#src/shared/model/snapshot-provider.ts';
import type { Snapshot } from '#src/shared/model/snapshot.ts';

/**
 * The pages a round's providers answered, by provider.
 */
type AnsweredPages = readonly (readonly [SnapshotProviderPort['name'], ProviderPage])[];

/**
 * Judges the candidates of a round in order, each until the scan is full; the scan and how many candidates were taken.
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
 * The track holding the failure its answer was, when it was one; any other track stays as it is.
 */
const settleFailure = (track: Track, answers: readonly Answer[]): Track => {
  return pipe(
    Array.findFirst(answers, (answer) => {
      return answer.port.name === track.port.name;
    }),
    Option.flatMap((answer) => {
      return Result.getFailure(answer.outcome);
    }),
    Option.match({
      onNone: Function.constant(track),
      onSome: (failure) => {
        return {
          ...track,
          failure: Option.some(failure),
        };
      },
    }),
  );
};

/**
 * The track moved on to the continuation of the page it answered, when it answered one.
 */
const advanceTrack = (track: Track, pages: AnsweredPages): Track => {
  return Option.match(
    Array.findFirst(pages, ([name]) => {
      return name === track.port.name;
    }),
    {
      onNone: Function.constant(track),
      onSome: ([, page]) => {
        return {
          ...track,
          position: positionAfterPage(page),
        };
      },
    },
  );
};

/**
 * How many files the pages of a round reported as unreadable.
 */
const unreadableIn = (pages: AnsweredPages) => {
  return Array.reduce(pages, 0, (count, [, page]) => {
    return count + (page.unreadable ?? 0);
  });
};

/**
 * The scan after a round it took whole: every provider that answered moves on to its continuation, the unreadable files of
 * the round's pages count as candidates dropped by the unreadable rule, and no candidate is left to pass over.
 */
const finishRound = (scan: Scan, pages: AnsweredPages): Scan => {
  const unreadable = unreadableIn(pages);

  return {
    ...scan,
    candidates: scan.candidates + unreadable,
    dropped: {
      ...scan.dropped,
      unreadable: scan.dropped.unreadable + unreadable,
    },
    round: [],
    shown: [],
    tracks: Array.map(scan.tracks, (track) => {
      return advanceTrack(track, pages);
    }),
  };
};

/**
 * The scan as a round's answers leave it before any candidate is judged: the round counted and the providers that failed
 * holding their failure.
 */
const roundOf = (scan: Scan, answers: readonly Answer[]): Scan => {
  return {
    ...scan,
    requests: scan.requests + answers.length,
    rounds: scan.rounds + 1,
    tracks: Array.map(scan.tracks, (track) => {
      return settleFailure(track, answers);
    }),
  };
};

/**
 * Whether a provider is unavailable or rate-limited, and has more to give: it failed in the round or is held to an earlier
 * wait, and its results do not end.
 */
const isWaitedFor = (track: Track) => {
  return track.position !== 'ended' && Option.exists(track.failure, isTransientFailure);
};

/**
 * Whether a provider forms the round: the scan resumes a round it is one of the providers of, or starts a new one, which
 * every provider forms.
 */
const formsRound = (before: Scan, track: Track) => {
  return Array.isReadonlyArrayEmpty(before.round) || Array.contains(before.round, track.port.name);
};

/**
 * Whether the round cannot be taken as it is: a provider that forms it is waited for. A round that resumes one is formed by
 * the providers the cursor names; a new one by every provider, those held to an earlier wait included. The photographs
 * such a provider lists too would otherwise be shown now and again when it answers.
 */
const isStalling = (before: Scan, settled: Scan) => {
  return Array.some(settled.tracks, (track) => {
    return formsRound(before, track) && isWaitedFor(track);
  });
};

/**
 * The origin keys of the photographs the scan shows of the round after it took the candidates: those it showed before and
 * those among the taken that it kept. A candidate it dropped is judged again, and dropped again, by the next page.
 */
const shownAfter = (shown: readonly SnapshotId[], judged: Scan, taken: readonly Snapshot[]) => {
  const keptKeys = Array.map(judged.kept, originKeyOf);

  const newlyShown = Array.filterMap(taken, (snapshot) => {
    const key = originKeyOf(snapshot);

    if (!Array.contains(keptKeys, key)) {
      return Result.failVoid;
    }

    return Result.succeed(key);
  });

  return Array.dedupe([...shown, ...newlyShown]);
};

/**
 * What a round's answers leave: the scan with the round counted and the failures held, and the pages that answered.
 */
interface RoundAnswers {
  readonly pages: AnsweredPages;
  readonly settled: Scan;
}

/**
 * Takes the merged candidates of a round into the scan, those the scan showed of the round already left out. A round the
 * scan ends inside leaves every provider at the position it asked, and `shown` holds the photographs of it shown so far, so
 * the next search asks the same pages and leaves them out; a round taken whole is finished by {@link finishRound}.
 */
const takeRound = (scope: ScanScope, before: Scan, { pages, settled }: RoundAnswers): Scan => {
  const merged = dedupeSnapshots(
    Array.flatMap(pages, ([, page]) => {
      return page.candidates;
    }),
  );

  const candidates = Array.filter(merged, (snapshot) => {
    return !Array.contains(before.shown, originKeyOf(snapshot));
  });

  const [judged, taken] = takeCandidates(scope, settled, candidates);

  if (taken < candidates.length) {
    return {
      ...judged,
      round: Array.map(pages, ([name]) => {
        return name;
      }),
      shown: shownAfter(before.shown, judged, Array.take(candidates, taken)),
    };
  }

  return finishRound(judged, pages);
};

/**
 * Takes a round's answers into the scan. A round that a provider is waited for in (one that is unavailable or rate-limited,
 * or held to an earlier wait; a provider that failed for another reason, such as one turned off, is not waited for) is not
 * taken: the scan stalls and keeps the snapshots of the rounds it finished before, with the cursor as it stood after them.
 * Otherwise the pages of the providers that answered are merged, each photograph once, led by the most trusted provider's
 * record with every origin kept, and taken by {@link takeRound}; a provider that failed for a reason that does not pass
 * is left out of the merge, and a round that resumes shrinks by it without moving the photographs it shows.
 */
export const takeAnswers = (scope: ScanScope, scan: Scan, answers: readonly Answer[]): Scan => {
  const settled = roundOf(scan, answers);

  if (isStalling(scan, settled)) {
    return {
      ...settled,
      stalled: true,
    };
  }

  const pages: AnsweredPages = Array.filterMap(answers, (answer) => {
    return Result.map(answer.outcome, (page) => {
      return Tuple.make(answer.port.name, page);
    });
  });

  return takeRound(scope, scan, {
    pages,
    settled,
  });
};
