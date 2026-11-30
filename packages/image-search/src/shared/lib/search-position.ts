import { Array, Effect, Function, Option, Record, Schema, Struct, Tuple } from 'effect';

import { CursorPositionSchema, type SearchPosition, type SkippedCandidates } from '#src/shared/model/snapshot-cursor.ts';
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
 * Checks that the continuation of a provider's page fits a search cursor: one that does not (past its longest length, or
 * not what the provider continues with) fails as an invalid response of that provider.
 */
export const requireContinuationFits = (provider: SnapshotProviderPort, page: ProviderPage) => {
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
 * The cursor's entry of the candidates shown already, or no entry when none are.
 */
const skippedEntries = (skipped: SkippedCandidates): readonly (readonly [string, SkippedCandidates])[] => {
  if (Array.isReadonlyArrayEmpty(Struct.keys(skipped))) {
    return [];
  }

  return [Tuple.make('skipped', skipped)];
};

/**
 * The cursor of the page after a scan, as a field of the page, or no field once every provider's results end: the
 * positions of all providers in one cursor, and for each provider the scan ended inside the page of, how many of its
 * candidates were shown, so the next page continues right after the last snapshot of this one. A provider's position that
 * failed stays where it was, so the next page asks it again.
 */
export const nextCursorField = (positions: readonly ProviderPositionEntry[], skipped: SkippedCandidates) => {
  if (isEveryEnded(positions)) {
    return Effect.succeed({});
  }

  return encodeCursor(Record.fromEntries([...positions, ...skippedEntries(skipped)])).pipe(
    Effect.map((nextCursor) => {
      return {
        nextCursor,
      };
    }),
    // A position is a fixed shape of short values (the longest, a Commons parameter, is 200 characters), so the cursor never outgrows its length.
    Effect.orDie,
  );
};
