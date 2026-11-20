import { DateTime } from 'effect';

import { Generation } from '@/features/generations/model/generation';
import type { GenerationStatusSchema } from '@/features/generations/model/generation-status';
import { IdentifierSchema } from '@/shared/model/identifiers';

/**
 * When every record under test was created.
 */
export const CREATED = DateTime.makeUnsafe('2026-01-01T00:00:00.000Z');

/**
 * An individual generation of request `request` in draft `draft` with the given status.
 */
export const generation = (status: typeof GenerationStatusSchema.Type) => {
  return Generation.make({ created: CREATED, draftId: IdentifierSchema.make('draft'), requestId: IdentifierSchema.make('request'), resolution: '2k', status });
};
