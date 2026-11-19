import { DateTime } from 'effect';

import type { GroupStateSchema } from '@/features/generations/model/group-views';
import type { ResultInfoSchema } from '@/features/results/model/result-views';
import { type GenerationRef, IdentifierSchema } from '@/shared/model/identity';

/**
 * A finished group of one ready image at the address, as the server saved it.
 */
export const finishedGroup = (address: GenerationRef): typeof GroupStateSchema.Type => {
  return {
    count: 1,
    counts: { active: 0, deleted: 0, failed: 0, queued: 0, ready: 1, unknown: 0 },
    cover_request_id: 'member',
    created: DateTime.makeUnsafe('2026-11-18'),
    draft_id: address.draftId,
    items: [{ download_url: `/download/${address.draftId}/member`, draft_id: address.draftId, error: null, index: 1, request_id: IdentifierSchema.make('member'), status: 'Ready' }],
    kind: 'bulk',
    polling: { continue_polling: false, retry_after_seconds: null },
    prompt: 'A saved composition',
    prompt_details: { source: 'submitted', text: 'A saved composition' },
    request_id: address.requestId,
    resolution: '2k',
    status: 'Ready',
    submission_remaining: false,
    view_url: `/generations/${address.draftId}/${address.requestId}`,
  };
};

/**
 * The details of a finished PNG generation at the address, with the URLs the server presents for it.
 */
export const finishedResult = (address: GenerationRef): typeof ResultInfoSchema.Type => {
  return {
    download_url: `https://studio.example/download/${address.draftId}/${address.requestId}`,
    draft_id: address.draftId,
    height: 1024,
    mime: 'image/png',
    preview_url: `https://studio.example/image/${address.draftId}/${address.requestId}?view=detail&width=960`,
    prompt: { source: 'submitted', text: 'A saved composition' },
    request_id: address.requestId,
    size_bytes: 2_097_152,
    width: 768,
  };
};
