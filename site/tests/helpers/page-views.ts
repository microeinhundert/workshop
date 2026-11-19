import { DateTime } from 'effect';

import type { GroupStateSchema } from '@/features/generations/model/group-views';
import type { ResultInfoSchema } from '@/features/results/model/result-views';
import type { GenerationAddressSchema } from '@/shared/model/identity';

/**
 * The generation or group a page shows.
 */
type GenerationAddress = typeof GenerationAddressSchema.Type;

/**
 * A finished group of one ready image at the address, as the server saved it.
 */
export const finishedGroup = (address: GenerationAddress): typeof GroupStateSchema.Type => {
  return {
    ...address,
    count: 1,
    counts: { active: 0, deleted: 0, failed: 0, queued: 0, ready: 1, unknown: 0 },
    cover_request_id: 'member',
    created: DateTime.makeUnsafe('2026-11-18'),
    items: [{ download_url: `/download/${address.draft_id}/member`, draft_id: address.draft_id, error: null, index: 1, request_id: 'member', status: 'Ready' }],
    kind: 'bulk',
    polling: { continue_polling: false, retry_after_seconds: null },
    prompt: 'A saved composition',
    prompt_details: { source: 'submitted', text: 'A saved composition' },
    resolution: '2k',
    status: 'Ready',
    submission_remaining: false,
    view_url: `/generations/${address.draft_id}/${address.request_id}`,
  };
};

/**
 * The details of a finished PNG generation at the address, with the URLs the server presents for it.
 */
export const finishedResult = (address: GenerationAddress): typeof ResultInfoSchema.Type => {
  return {
    ...address,
    download_url: `https://studio.example/download/${address.draft_id}/${address.request_id}`,
    height: 1024,
    mime: 'image/png',
    preview_url: `https://studio.example/image/${address.draft_id}/${address.request_id}?view=detail&width=960`,
    prompt: { source: 'submitted', text: 'A saved composition' },
    size_bytes: 2_097_152,
    width: 768,
  };
};
