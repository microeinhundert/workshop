import type { SnapshotId } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Function, Option, Struct } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { SnapshotFavorite, SnapshotFavoritesSchema, SnapshotRejectionsSchema } from '#src/features/snapshots/model/snapshot-choices.ts';
import type { CallFailure } from '#src/shared/model/call-failure.ts';

/**
 * The favorites saved so far, newest first, as the favorites query holds them; none while they load or when they could
 * not be read.
 */
export const favoritesOf = (result: AsyncResult.AsyncResult<typeof SnapshotFavoritesSchema.Type, CallFailure>): readonly SnapshotFavorite[] => {
  return Option.match(AsyncResult.value(result), {
    onNone: Function.constant([]),
    onSome: Struct.get('favorites'),
  });
};

/**
 * The ids of the snapshots the person rejected, as the rejections query holds them; none while they load or when they
 * could not be read.
 */
export const rejectedIdsOf = (result: AsyncResult.AsyncResult<typeof SnapshotRejectionsSchema.Type, CallFailure>): readonly SnapshotId[] => {
  return Option.match(AsyncResult.value(result), {
    onNone: Function.constant([]),
    onSome: Struct.get('ids'),
  });
};
