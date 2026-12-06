import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { ReferenceKeySchema } from '#src/features/drafts/model/reference-images.ts';
import type { StageId } from '#src/features/drafts/model/stage-catalog.ts';
import { nextUploadSlot, photoSavedMessage, requestedReferenceSlot, UploadSlotSchema, uploadSlotLabel } from '#src/features/drafts/model/upload-slot.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * The draft a photo is saved for.
 */
const DRAFT_ID = DraftIdSchema.make('draft-7');

/**
 * The slot of an outfit reference.
 */
const OUTFIT = UploadSlotSchema.cases.Reference.make({
  purpose: 'Use this outfit',
  referenceKey: ReferenceKeySchema.make('outfit'),
});

describe('Upload slot', () => {
  it.each<'person' | 'scene'>(['scene', 'person'])('is the %s photo while the next stage is the %s upload', (role) => {
    assert.deepStrictEqual(
      nextUploadSlot(role),
      Option.some(
        UploadSlotSchema.cases.Photo.make({
          role,
        }),
      ),
    );
  });

  it.each<StageId>(['pose', 'generationMode', 'reviewAndGenerate'])('is none while the next stage is %s', (stage) => {
    assert.deepStrictEqual(nextUploadSlot(stage), Option.none());
  });

  it('is the reference under the requested key and purpose', () => {
    assert.deepStrictEqual(
      requestedReferenceSlot({
        purpose: 'Use this outfit',
        referenceKey: ReferenceKeySchema.make('outfit'),
      }),
      Option.some(OUTFIT),
    );
  });

  it.each([
    {
      label: 'Upload your scene photo',
      slot: UploadSlotSchema.cases.Photo.make({
        role: 'scene',
      }),
    },
    {
      label: 'Upload your person photo',
      slot: UploadSlotSchema.cases.Photo.make({
        role: 'person',
      }),
    },
    {
      label: 'Upload the reference photo: Use this outfit',
      slot: OUTFIT,
    },
  ])('labels its control "$label"', ({ label, slot }) => {
    assert.strictEqual(uploadSlotLabel(slot), label);
  });

  it.each([
    {
      message: 'FLUX ui: action=photo_saved; draft=draft-7; role=scene',
      slot: UploadSlotSchema.cases.Photo.make({
        role: 'scene',
      }),
    },
    {
      message: 'FLUX ui: action=photo_saved; draft=draft-7; role=person',
      slot: UploadSlotSchema.cases.Photo.make({
        role: 'person',
      }),
    },
    {
      message: 'FLUX ui: action=photo_saved; draft=draft-7; role=reference; referenceKey=outfit',
      slot: OUTFIT,
    },
  ])('tells the conversation $message', ({ message, slot }) => {
    assert.strictEqual(photoSavedMessage(DRAFT_ID, slot), message);
  });
});
