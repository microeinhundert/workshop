import { describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Effect, Schema } from 'effect';

import { AttachmentRequestSchema } from '@/features/drafts/model/attachment-request';

/**
 * Decodes the arguments of an attach call into an attach request.
 */
const decodeRequest = Schema.decodeUnknownEffect(AttachmentRequestSchema);

describe('Attach requests', () => {
  it.effect('decodes a primary image without reference fields as an empty key and purpose', () => {
    return Effect.gen(function* () {
      const request = yield* decodeRequest({ draft_id: 'draft', file: {}, role: 'scene' });
      deepStrictEqual(request, { draft_id: 'draft', file: {}, purpose: '', reference_key: '', role: 'scene' });
    });
  });

  it.effect('decodes the key and purpose of a named reference', () => {
    return Effect.gen(function* () {
      const request = yield* decodeRequest({ draft_id: 'draft', purpose: 'Wardrobe', reference_key: 'jacket', role: 'reference' });
      deepStrictEqual(request, { draft_id: 'draft', purpose: 'Wardrobe', reference_key: 'jacket', role: 'reference' });
    });
  });
});
