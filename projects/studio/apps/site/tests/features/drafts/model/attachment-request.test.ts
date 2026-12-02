import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { AttachmentRequestSchema } from '#src/features/drafts/model/attachment-request.ts';
import { ReferenceKeySchema } from '#src/features/drafts/model/reference-images.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * Decodes the arguments of an attach call into an attach request.
 */
const decodeRequest = Schema.decodeUnknownEffect(AttachmentRequestSchema);

describe('Attach requests', () => {
  it.effect('decodes a primary image without reference fields as no key and an empty purpose', () => {
    return Effect.gen(function* () {
      const request = yield* decodeRequest({
        draftId: 'draft',
        file: {},
        role: 'scene',
      });

      assert.deepStrictEqual(request, {
        draftId: DraftIdSchema.make('draft'),
        file: {},
        purpose: '',
        role: 'scene',
      });
    });
  });

  it.effect('decodes the key and purpose of a named reference', () => {
    return Effect.gen(function* () {
      const request = yield* decodeRequest({
        draftId: 'draft',
        purpose: 'Wardrobe',
        referenceKey: 'jacket',
        role: 'reference',
      });

      assert.deepStrictEqual(request, {
        draftId: DraftIdSchema.make('draft'),
        purpose: 'Wardrobe',
        referenceKey: ReferenceKeySchema.make('jacket'),
        role: 'reference',
      });
    });
  });
});
