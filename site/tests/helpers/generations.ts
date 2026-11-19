import { DateTime, Option } from 'effect';

import { Generation } from '@/features/generations/model/generation';
import { IdentifierSchema } from '@/shared/model/identity';
import type { GenerationStatusSchema } from '@/shared/model/schemas';

/**
 * Private BFL polling URL of a polled generation.
 */
const POLLING_URL = 'https://api.bfl.ai/poll';

/**
 * A generation of request `request` in draft `draft` as a status check reports it: in the given status and, unless
 * the URL is none, with a provider polling URL.
 */
export const polledGeneration = (status: typeof GenerationStatusSchema.Type, pollingUrl: Option.Option<string> = Option.some(POLLING_URL)) => {
  return Generation.make({
    created: DateTime.makeUnsafe('2026-01-01T00:00:00.000Z'),
    draft_id: IdentifierSchema.make('draft'),
    id: IdentifierSchema.make('request'),
    polling_url: Option.getOrUndefined(pollingUrl),
    resolution: '2k',
    status,
  });
};
