import { Array, Function, Option, pipe, Result, Tuple } from 'effect';

import { positionAfterPage } from '#src/shared/lib/search-position.ts';
import { type Answer, isFull, type Scan, type ScanScope, takeInto, type Track } from '#src/shared/lib/snapshot-scan.ts';
import { dedupeSnapshots } from '#src/shared/model/snapshot-origins.ts';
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
    skip: 0,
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
 * Whether every provider that formed the resumed round answered with a page; a scan that resumes no round has none to
 * wait for.
 */
const hasEveryAnswered = (scan: Scan, pages: AnsweredPages) => {
  return Array.every(scan.round, (name) => {
    return Array.some(pages, ([answered]) => {
      return answered === name;
    });
  });
};

/**
 * Takes a round's answers into the scan. A round the scan resumes is rebuilt from exactly the providers that formed it: when
 * one of them did not answer, nothing of the round is taken and the scan stalls, so its page holds nothing, names the
 * provider that failed and carries the cursor it was given. Otherwise the pages of every provider are merged first, each photograph once, led by the
 * most trusted provider's record with every origin kept, and the merged candidates are judged in order after the
 * `skip` the scan resumes past, until the scan holds its page size. A round the scan ends inside leaves every provider
 * at the position it asked, and `skip` counts the merged candidates taken, so the next search asks the same pages and
 * passes them over; a round taken whole is finished by {@link finishRound}.
 */
export const takeAnswers = (scope: ScanScope, scan: Scan, answers: readonly Answer[]): Scan => {
  const pages: AnsweredPages = Array.filterMap(answers, (answer) => {
    return Result.map(answer.outcome, (page) => {
      return Tuple.make(answer.port.name, page);
    });
  });

  const merged = dedupeSnapshots(
    Array.flatMap(pages, ([, page]) => {
      return page.candidates;
    }),
  );

  if (!hasEveryAnswered(scan, pages)) {
    return {
      ...roundOf(scan, answers),
      stalled: true,
    };
  }

  const candidates = Array.drop(merged, scan.skip);
  const [judged, taken] = takeCandidates(scope, roundOf(scan, answers), candidates);

  if (taken < candidates.length) {
    return {
      ...judged,
      round: Array.map(pages, ([name]) => {
        return name;
      }),
      skip: scan.skip + taken,
    };
  }

  return finishRound(judged, pages);
};
