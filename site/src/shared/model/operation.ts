import type { Effect } from 'effect';

import type { StudioFailure } from '@/shared/model/errors';

export type Operation<Success> = Effect.Effect<Success, StudioFailure>;

export interface Page<Item> {
  readonly cursor: null | string;
  readonly items: readonly Item[];
}
