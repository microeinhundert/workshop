import { DateTime } from 'effect';

import type { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { IdentifierSchema } from '#src/shared/model/identifiers.ts';

/**
 * When every record under test was created.
 */
export const CREATED = DateTime.makeUnsafe('2026-01-01T00:00:00.000Z');

/**
 * An individual generation of request `request` in draft `draft` with the given status.
 */
export const generation = (status: typeof GenerationStatusSchema.Type) => {
  return Generation.make({
    created: CREATED,
    draftId: IdentifierSchema.make('draft'),
    requestId: IdentifierSchema.make('request'),
    resolution: '2k',
    status,
  });
};
