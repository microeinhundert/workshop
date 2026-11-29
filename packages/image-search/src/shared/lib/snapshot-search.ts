import { Array, DateTime, Effect, Option, Result, Schema } from 'effect';

import { captureWindowAt, requireCaptureInWindow } from '#src/shared/model/capture-window.ts';
import { CursorPositionSchema } from '#src/shared/model/snapshot-cursor.ts';
import { ProviderResponseInvalid, SnapshotCursorError, SnapshotProviderError } from '#src/shared/model/snapshot-failures.ts';
import { SnapshotPageSchema, type SnapshotSearchStart } from '#src/shared/model/snapshot-page.ts';
import { type ProviderContinuation, SnapshotProvider, type SnapshotProviderPort } from '#src/shared/model/snapshot-provider.ts';

/**
 * The words a search sends the provider: the place the gallery shows by default, Germany.
 */
const DEFAULT_QUERY = 'Germany';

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
 * One page of the gallery's search: the provider's next page of results, kept to the snapshots whose capture date
 * passes the strict rule for the rolling five-year window on today's date in Berlin, and the cursor of the page after it.
 */
export const searchSnapshots = Effect.fn('SnapshotSearch.searchSnapshots')(function* (start: SnapshotSearchStart) {
  const provider = yield* SnapshotProvider;
  const continuation = yield* continuationAfter(start);
  const now = yield* DateTime.now;

  const page = yield* provider.search({
    continuation,
    query: DEFAULT_QUERY,
  });

  const window = captureWindowAt(now);

  const snapshots = Array.filter(page.candidates, (snapshot) => {
    return Result.isSuccess(requireCaptureInWindow(snapshot.captureDate, window));
  });

  const cursor = yield* nextCursorField(provider, page.continuation);

  return SnapshotPageSchema.make({
    ...cursor,
    snapshots,
  });
});
