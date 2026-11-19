import type { Effect, Option } from 'effect';

import type { StudioFailure } from '@/shared/model/errors';

export type Operation<Success> = Effect.Effect<Success, StudioFailure>;

export interface Page<Item> {
  readonly items: readonly Item[];
  readonly next_cursor: Option.Option<string>;
}
