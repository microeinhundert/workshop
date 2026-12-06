import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { DraftCardMetaSchema } from '#src/features/drafts/model/draft-card.ts';
import { ReferenceKeySchema } from '#src/features/drafts/model/reference-images.ts';
import { UploadSlotSchema } from '#src/features/drafts/model/upload-slot.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';
import { prepared, referenceKeys } from '#tests/helpers/reference-scenarios.ts';
import type { Studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Asks for the upload of a shoes reference photo of a draft.
 */
const requestShoes = (fixture: Studio, draftId: string, user?: string) => {
  return fixture.call(
    'compose_request_reference',
    {
      draftId,
      purpose: 'Use the shoes',
      referenceKey: 'shoes',
    },
    user,
  );
};

describe(
  'Requesting a reference photo',
  {
    timeout: IMAGE_WORK_TIMEOUT,
  },
  () => {
    it.effect('answers the draft card whose upload slot is the requested reference', () => {
      return Effect.gen(function* () {
        const { draft, fixture } = yield* prepared;

        const result = yield* requestShoes(fixture, draft.id);
        const { draftCard } = yield* Schema.decodeUnknownEffect(DraftCardMetaSchema)(result._meta);

        assert.deepStrictEqual(
          draftCard.upload,
          UploadSlotSchema.cases.Reference.make({
            purpose: 'Use the shoes',
            referenceKey: ReferenceKeySchema.make('shoes'),
          }),
        );
        assert.deepStrictEqual(draftCard.photos, []);
        assert.strictEqual(draftCard.id, draft.id);
      });
    });

    it.effect('stores nothing: the draft keeps the references it had', () => {
      return Effect.gen(function* () {
        const { draft, fixture } = yield* prepared;

        yield* requestShoes(fixture, draft.id);

        const after = yield* fixture.tool('compose_draft_state', {
          draftId: draft.id,
        });

        assert.deepStrictEqual(referenceKeys(after), ['outfit']);
      });
    });

    it.effect('does not allow another user to request a reference for a draft', () => {
      return Effect.gen(function* () {
        const { draft, fixture } = yield* prepared;

        const failure = yield* fixture.toolError(
          'compose_request_reference',
          {
            draftId: draft.id,
            purpose: 'Use the shoes',
            referenceKey: 'shoes',
          },
          'bob',
        );

        assert.strictEqual(failure.message, 'Composition not found');
      });
    });

    it.effect('rejects a scene as the key of an optional reference', () => {
      return Effect.gen(function* () {
        const { draft, fixture } = yield* prepared;

        const failure = yield* fixture.toolError('compose_request_reference', {
          draftId: draft.id,
          purpose: 'Use the scene',
          referenceKey: 'scene',
        });

        assert.include(failure.message, 'Use a short lowercase reference key, such as outfit or shoes');
      });
    });
  },
);
