import type { StudioFailure } from '@studio/shared/model/studio-failures.ts';
import type { Effect, Option } from 'effect';

/**
 * An effect of the Studio that fails only with a typed Studio failure.
 */
export type Operation<Success> = Effect.Effect<Success, StudioFailure>;

/**
 * One page of a listing: its items and the cursor of the next page, if there is one.
 */
export interface Page<Item> {
  readonly items: readonly Item[];
  readonly nextCursor: Option.Option<string>;
}
