import type { Effect, Option } from 'effect';

import type { ListingCursor } from '#src/shared/model/listing-cursor.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * An effect of the Studio that fails only with a typed Studio failure.
 */
export type Operation<Success> = Effect.Effect<Success, StudioFailure>;

/**
 * One page of a listing: its items and the cursor of the next page, if there is one.
 */
export interface Page<Item> {
  readonly items: readonly Item[];
  readonly nextCursor: Option.Option<ListingCursor>;
  readonly previousCursor: Option.Option<ListingCursor>;
}
