import { Array, Function, Option, pipe, Result, Tuple } from 'effect';

import { positionAfterPage } from '#src/shared/lib/search-position.ts';
import { type Answer, isFull, type Scan, type ScanScope, takeInto, type Track } from '#src/shared/lib/snapshot-scan.ts';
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
 * The scan after a round it took whole: every provider that answered moves on to its continuation, the unreadable files
 * of the round's pages count as candidates dropped by the unreadable rule, and no candidate is left to pass over.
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
 * The scan as a round's answers leave it before any candidate is judged: the round counted and the providers that
 * failed holding their failure.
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
 * What a round holds and what the scan took of it.
 */
interface RoundTaken {
  readonly round: readonly Snapshot[];
  readonly taken: readonly Snapshot[];
}

/**
 * The origin keys of the photographs the scan shows of the round after it took the candidates: those it showed before
 * and those among the taken that it kept, of the photographs the round holds now: the keys of a provider that left the
 * round are not carried on, which keeps them within the round's size. A candidate it dropped is judged again, and
 * dropped again, by the next page.
 */
const shownAfter = (shown: readonly SnapshotId[], judged: Scan, { round, taken }: RoundTaken) => {
  const keptKeys = Array.map(judged.kept, originKeyOf);
  const roundKeys = Array.map(round, originKeyOf);

  const newlyShown = Array.filterMap(taken, (snapshot) => {
    const key = originKeyOf(snapshot);

    if (!Array.contains(keptKeys, key)) {
      return Result.failVoid;
    }

    return Result.succeed(key);
  });

  return Array.filter(Array.dedupe([...shown, ...newlyShown]), (key) => {
    return Array.contains(roundKeys, key);
  });
};

/**
 * What a round's answers leave: the scan with the round counted and the failures held, and the pages that answered.
 */
interface RoundAnswers {
  readonly pages: AnsweredPages;
  readonly settled: Scan;
}

/**
 * Takes the merged candidates of a round into the scan, those the scan showed of the round already left out. A round
 * the scan ends inside leaves every provider at the position it asked, and `shown` holds the photographs of it shown so
 * far, so the next search asks the same pages and leaves them out; a round taken whole is finished by
 * {@link finishRound}.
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
      shown: shownAfter(before.shown, judged, {
        round: merged,
        taken: Array.take(candidates, taken),
      }),
    };
  }

  return finishRound(judged, pages);
};

/**
 * Takes a round's answers into the scan. The pages of the providers that answered are merged, each photograph once, led
 * by the most trusted provider's record with every origin kept, and taken by {@link takeRound}. A provider that failed
 * is left out, whether the round is new or resumed (a provider held to an earlier wait, as one that is rate-limited, is
 * not asked at all): it keeps its position and is asked again by a later round, whose pages show its photographs then,
 * a photograph it shares with a provider that showed it already once more, under its own ID and the same origin key.
 * Only the providers that answered advance.
 */
export const takeAnswers = (scope: ScanScope, scan: Scan, answers: readonly Answer[]): Scan => {
  const pages: AnsweredPages = Array.filterMap(answers, (answer) => {
    return Result.map(answer.outcome, (page) => {
      return Tuple.make(answer.port.name, page);
    });
  });

  return takeRound(scope, scan, {
    pages,
    settled: roundOf(scan, answers),
  });
};
