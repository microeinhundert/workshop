import type { Effect, Option } from 'effect';

import type { StudioFailure } from '@/shared/model/errors';

export type Operation<Success> = Effect.Effect<Success, StudioFailure>;

export interface Page<Item> {
  readonly cursor: Option.Option<string>;
  readonly items: readonly Item[];
}
