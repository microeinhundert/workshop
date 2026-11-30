import { Array, DateTime, Effect, Option, Predicate, Tuple } from 'effect';

import { answeredTracks, applyBlocks, rememberBlocks } from '#src/shared/lib/provider-blocking.ts';
import { nextCursorField, positionAfter, requireContinuationFits } from '#src/shared/lib/search-position.ts';
import { takeAnswers } from '#src/shared/lib/snapshot-round.ts';
import { type Answer, cursorPositionOf, firstScan, isAsked, isBudgetSpent, isScanDone, providerScanOf, type Scan, type ScanScope, type Track } from '#src/shared/lib/snapshot-scan.ts';
import { captureWindowAt } from '#src/shared/model/capture-window.ts';
import { rankSnapshots } from '#src/shared/model/eligibility.ts';
import { searchQueryOf } from '#src/shared/model/search-query.ts';
import { PAGE_TARGET, SnapshotPageSchema, type SnapshotSearchStart } from '#src/shared/model/snapshot-page.ts';
import { SnapshotProviders } from '#src/shared/model/snapshot-provider.ts';

/**
 * Asks one provider for the page after its position, keeping its failure instead of failing the round: a provider
 * that fails leaves the others' answers standing.
 */
const askProvider = (scope: ScanScope, track: Track): Effect.Effect<Answer> => {
  return track.port
    .search({
      continuation: Predicate.isString(track.position) ? Option.none() : Option.some(track.position),
      query: scope.query,
    })
    .pipe(
      Effect.tap((page) => {
        return requireContinuationFits(track.port, page);
      }),
      Effect.result,
      Effect.map((outcome) => {
        return {
          outcome,
          port: track.port,
        };
      }),
    );
};

/**
 * Asks every provider that still has results for its next page at once, round after round, each continuing the last,
 * until the scan is done.
 */
const scanProviders: (scope: ScanScope, scan: Scan) => Effect.Effect<Scan> = Effect.fnUntraced(function* (scope: ScanScope, scan: Scan) {
  if (isScanDone(scan)) {
    return scan;
  }

  const active = Array.filter(scan.tracks, (track) => {
    return isAsked(scan, track);
  });

  const answers = yield* Effect.all(
    Array.map(active, (track) => {
      return askProvider(scope, track);
    }),
    {
      concurrency: 'unbounded',
    },
  );

  return yield* scanProviders(scope, takeAnswers(scope, scan, answers));
});

/**
 * The page a finished scan makes: the passing snapshots ranked, what the scan judged and dropped, how each provider
 * answered, and one cursor with the position of each provider's results.
 */
const pageOf = Effect.fnUntraced(function* (scan: Scan) {
  const cursor = yield* nextCursorField(
    Array.map(scan.tracks, (track) => {
      return Tuple.make(track.port.name, cursorPositionOf(track));
    }),
    {
      providers: scan.round,
      shown: scan.shown,
    },
  );

  return SnapshotPageSchema.make({
    ...cursor,
    scan: {
      candidates: scan.candidates,
      dropped: scan.dropped,
      isBudgetSpent: isBudgetSpent(scan),
      providers: Array.map(scan.tracks, providerScanOf),
      requests: scan.requests,
      stalled: scan.stalled,
    },
    snapshots: rankSnapshots(scan.kept),
  });
});

/**
 * What the search of a start runs by: its filters, the words they make once for every provider, and the
 * capture window of today.
 */
const scopeOf = (start: SnapshotSearchStart, now: DateTime.DateTime): ScanScope => {
  return {
    filters: start.filters,
    query: searchQueryOf(start.filters),
    window: captureWindowAt(now),
  };
};

/**
 * Scans the providers that are not under a wait they asked for, and remembers the waits this scan's own answers named: a
 * provider that was skipped keeps the block it already had, which is never stored again.
 */
const scanUnderBlocks = Effect.fnUntraced(function* (start: SnapshotSearchStart, first: Scan, now: DateTime.Utc) {
  const tracks = yield* applyBlocks(first.tracks, now);

  const scan = yield* scanProviders(scopeOf(start, now), {
    ...first,
    tracks,
  });

  yield* rememberBlocks(answeredTracks(tracks, scan.tracks), now);

  return scan;
});

/**
 * One page of the gallery's search: every provider asked for its next bounded page at once, round after round, until the
 * page holds the start's `pageSize` snapshots ({@link PAGE_TARGET} unless it names fewer) that pass the filters, every
 * provider's results end or fail, or {@link REQUEST_BUDGET} rounds are made; the passing snapshots ranked, each photograph
 * once with every origin known, what the scan judged and dropped, how each provider answered, and one cursor with the
 * position of each provider's results. A page that ends inside a round leaves the providers at the positions that round
 * asked, and the cursor names them and the photographs of the round shown, so the next page continues right after the
 * last snapshot. A round in which a provider is unavailable or rate-limited (or held to an earlier wait, which is
 * rate-limited too) is not taken: the page keeps the snapshots of the rounds it finished before, lists the provider as
 * failed and is `stalled`, and its cursor stands where those rounds left it, so a later page asks the round again. A
 * provider that fails for another reason (`ProviderNotConfigured`, `ProviderResponseInvalid`) is left out of the round and
 * counts as ended in the cursor, so the search can reach its end without it. A provider that asked to wait (`Retry-After`)
 * is not asked again until its wait ends, in this search or any later one (`ProviderBlocks`); the search fails only when
 * every provider failed. The capture date always passes the strict rule for the rolling five-year window on today's date
 * in Berlin.
 */
export const searchSnapshots = Effect.fn('SnapshotSearch.searchSnapshots')(function* (start: SnapshotSearchStart) {
  const snapshotProviders = yield* SnapshotProviders;
  const position = yield* positionAfter(start);
  const now = yield* DateTime.now;

  const scan = yield* scanUnderBlocks(
    start,
    firstScan(snapshotProviders.providers, position, {
      pageSize: start.pageSize ?? PAGE_TARGET,
      resumed: position.resumed ?? {
        providers: [],
        shown: [],
      },
    }),
    now,
  );

  const failures = Array.getSomes(
    Array.map(scan.tracks, (track) => {
      return track.failure;
    }),
  );

  if (Array.isReadonlyArrayNonEmpty(failures) && failures.length === scan.tracks.length) {
    return yield* Array.headNonEmpty(failures);
  }

  return yield* pageOf(scan);
});
