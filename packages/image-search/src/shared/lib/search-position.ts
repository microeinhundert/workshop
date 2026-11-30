import { LookupTable } from '@studio/effect-kit';
import { Array, Effect, Function, Option, Record, Schema, Tuple } from 'effect';

import { CursorPositionSchema, PROVIDER_PAGE_SIZES, type ResumedRound, type SearchPosition } from '#src/shared/model/snapshot-cursor.ts';
import { ProviderResponseInvalid, SnapshotCursorError, SnapshotProviderError } from '#src/shared/model/snapshot-failures.ts';
import type { SnapshotProviderName } from '#src/shared/model/snapshot-id.ts';
import type { SnapshotSearchStart } from '#src/shared/model/snapshot-page.ts';
import type { ProviderContinuation, ProviderPage, SnapshotProviderPort } from '#src/shared/model/snapshot-provider.ts';

/**
 * Where one provider's results continue: at their `start`, at a continuation of the provider's own, or `ended`.
 */
export type ProviderPosition = 'ended' | 'start' | ProviderContinuation;

/**
 * One provider's position in a search: the provider and where its results continue.
 */
export type ProviderPositionEntry = readonly [SnapshotProviderName, ProviderPosition];

/**
 * Decodes a cursor into where the search continues at each provider.
 */
const decodeCursor = Schema.decodeEffect(CursorPositionSchema);

/**
 * Encodes where the search continues at each provider as a cursor, which checks the positions against what a cursor may
 * hold.
 */
const encodeCursor = Schema.encodeUnknownEffect(CursorPositionSchema);

/**
 * Where each provider's results continue after the cursor, or nowhere for the first page; a cursor the finder did not
 * issue fails.
 */
export const positionAfter = (start: SnapshotSearchStart): Effect.Effect<SearchPosition, SnapshotCursorError> => {
  return Option.match(Option.fromUndefinedOr(start.cursor), {
    onNone: Function.constant(Effect.succeed({})),
    onSome: (cursor) => {
      return decodeCursor(cursor).pipe(
        Effect.mapError((cause) => {
          return SnapshotCursorError.make({
            cause,
            message: 'This search cursor was not issued by the Snapshot Finder; start the search again',
          });
        }),
      );
    },
  });
};

/**
 * Where a provider's results continue after its page: at its continuation, or `ended` once it gives none.
 */
export const positionAfterPage = (page: ProviderPage): ProviderPosition => {
  return Option.getOrElse(page.continuation, Function.constant<ProviderPosition>('ended'));
};

/**
 * Checks that a provider's page fits a search cursor: one holding more candidates than the page size the finder asks for,
 * or whose continuation does not fit (past its longest length, or not what the provider continues with), fails as an
 * invalid response of that provider, so the round it joins never outgrows what a cursor holds.
 */
export const requireContinuationFits = (provider: SnapshotProviderPort, page: ProviderPage) => {
  if (page.candidates.length > LookupTable.get(PROVIDER_PAGE_SIZES, provider.name)) {
    return SnapshotProviderError.make({
      message: `${provider.name} answered with more candidates than the page size the finder asked for`,
      provider: provider.name,
      reason: ProviderResponseInvalid.make(),
    }).pipe(Effect.fail);
  }

  return encodeCursor(Record.singleton(provider.name, positionAfterPage(page))).pipe(
    Effect.mapError((cause) => {
      return SnapshotProviderError.make({
        cause,
        message: `The continuation of ${provider.name} does not fit a search cursor`,
        provider: provider.name,
        reason: ProviderResponseInvalid.make(),
      });
    }),
    Effect.asVoid,
  );
};

/**
 * Whether every position is `ended`.
 */
const isEveryEnded = (positions: readonly ProviderPositionEntry[]) => {
  return Array.every(positions, ([, position]) => {
    return position === 'ended';
  });
};

/**
 * The cursor's entry of the round a page ended inside, or no entry when it ended between rounds, or inside a round that
 * showed nothing of it yet.
 */
const resumedEntries = (resumed: ResumedRound): readonly (readonly [string, ResumedRound])[] => {
  if (Array.isReadonlyArrayEmpty(resumed.shown)) {
    return [];
  }

  return [Tuple.make('resumed', resumed)];
};

/**
 * The cursor of the page after a scan, as a field of the page, or no field once every provider's results end: the
 * positions of all providers in one cursor, and the round the scan ended inside with the origin keys of the photographs
 * of it shown, so the next page asks the same providers and continues right after the last snapshot of this one. A provider's position that
 * failed stays where it was, so the next page asks it again.
 */
export const nextCursorField = (positions: readonly ProviderPositionEntry[], resumed: ResumedRound) => {
  if (isEveryEnded(positions)) {
    return Effect.succeed({});
  }

  return encodeCursor(Record.fromEntries([...positions, ...resumedEntries(resumed)])).pipe(
    Effect.map((nextCursor) => {
      return {
        nextCursor,
      };
    }),
    // A position is a fixed shape of short values (the longest, a Commons parameter, is 200 characters), and the round is at most
    // three provider names and the origin keys of at most MAX_ROUND_CANDIDATES photographs, which every provider page is held
    // to by requireContinuationFits, so the cursor never outgrows its length.
    Effect.orDie,
  );
};
