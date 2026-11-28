import { TestHost } from '@effect/ui/testing';
import { DateTime, Layer } from 'effect';

import { ListFavorites } from '#src/features/generations/client/listing-queries.ts';
import { ResultInfo } from '#src/features/results/client/result-queries.ts';
import type { SetFavorite } from '#src/features/results/ui/favorite-toggle/favorite-toggle.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

/**
 * The time a choice in the command tests marks a favorite at.
 */
export const MARKED_AT = DateTime.makeUnsafe('2026-01-01T00:00:00Z');

/**
 * The generation the stand-alone star marks.
 */
export const GENERATION = generationRef('draft', 'job');

/**
 * The stand-alone star's generation, chosen a favorite.
 */
export const MARKED = {
  ...GENERATION,
  favoritedAt: MARKED_AT,
};

/**
 * The Studio failure a save ends with when its generation is gone.
 */
export const GONE = NotFoundError.make({
  message: 'Generation not found',
});

/**
 * The page's details and the favorites query over the in-process Studio RPC client, on the test host, beneath the
 * favorite command `command` provides.
 */
export const withQueries = <Failure, Requirements>(command: Layer.Layer<SetFavorite, Failure, Requirements>) => {
  return command.pipe(Layer.provideMerge(Layer.mergeAll(ListFavorites.layer, ResultInfo.layer)), Layer.provideMerge(studioClientLayer), Layer.provideMerge(TestHost.layer()));
};
