import { type Option, Result, Schema, Struct } from 'effect';

import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';

/**
 * The field a view of a generation carries its favorite time in, absent while the generation is no favorite.
 */
export const FAVORITE_FIELDS = {
  favoritedAt: Schema.optionalKey(Schema.DateTimeUtcFromString),
};

/**
 * Whether a generation is a favorite, and since when: the answer to marking or unmarking one.
 */
export const FavoriteStateSchema = Schema.Struct(Struct.assign(GenerationRefSchema.fields, FAVORITE_FIELDS));

/**
 * The failure of marking or unmarking a record that is no live individual generation.
 */
const notFavoritable = () => {
  return NotFoundError.make({
    message: 'Generation not found',
  });
};

/**
 * The favorite time a generation was marked with, failing when no live individual generation was marked.
 */
export const requireMarkedFavorite = <Time>(marked: Option.Option<Time>): Result.Result<Time, NotFoundError> => {
  return Result.fromOption(marked, notFavoritable);
};

/**
 * Fails unless a live individual generation was unmarked.
 */
export const requireUnmarkedFavorite = (isUnmarked: boolean): Result.Result<void, NotFoundError> => {
  if (!isUnmarked) {
    return Result.fail(notFavoritable());
  }

  return Result.void;
};
