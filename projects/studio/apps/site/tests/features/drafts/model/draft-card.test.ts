import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { draftCardStatus } from '#src/features/drafts/model/draft-card-status.ts';
import { draftCardOf, type DraftCardSource } from '#src/features/drafts/model/draft-card.ts';
import { ReferenceKeySchema } from '#src/features/drafts/model/reference-images.ts';
import { UploadSlotSchema } from '#src/features/drafts/model/upload-slot.ts';
import { DraftIdSchema, ImageIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * A draft that has chosen its generation mode and its pose but has no prompt or images yet.
 */
const DRAFT: DraftCardSource = {
  answers: {
    generationMode: {
      id: 'walk_through',
      label: 'Walk through',
    },
    pose: {
      id: 'standing',
      label: 'Standing tall',
    },
  },
  awaiting: 'user',
  id: DraftIdSchema.make('draft-1'),
  nextStage: 'scene',
  prompt: '',
  references: [],
  resolution: '2k',
};

/**
 * The reference an attached image is.
 */
const ATTACHED = {
  id: ImageIdSchema.make('image-1'),
};

/**
 * The thumbnails of a draft that has none prepared.
 */
const NO_THUMBNAILS = {
  person: Option.none(),
  scene: Option.none(),
};

/**
 * The slot of a reference photo a model asked for.
 */
const OUTFIT_SLOT = UploadSlotSchema.cases.Reference.make({
  purpose: 'Use this outfit',
  referenceKey: ReferenceKeySchema.make('outfit'),
});

describe('Draft card', () => {
  it('lists the chosen options in the order the questionnaire asks them, under the title of their stage', () => {
    const card = draftCardOf(DRAFT, NO_THUMBNAILS, Option.none());

    assert.deepStrictEqual(card.choices, [
      {
        label: 'Walk through',
        stage: 'Generation mode',
      },
      {
        label: 'Standing tall',
        stage: 'Pose',
      },
    ]);
  });

  it('carries each thumbnail as base64 under its role', () => {
    const card = draftCardOf(
      {
        ...DRAFT,
        scene: ATTACHED,
      },
      {
        person: Option.none(),
        scene: Option.some({
          data: Uint8Array.of(1, 2, 3),
          mime: 'image/jpeg',
        }),
      },
      Option.none(),
    );

    assert.deepStrictEqual(card.thumbnails, [
      {
        data: Uint8Array.of(1, 2, 3),
        mime: 'image/jpeg',
        role: 'scene',
      },
    ]);
  });

  it('names the images a draft still needs, and the step that comes next', () => {
    const status = draftCardStatus(
      draftCardOf(
        {
          ...DRAFT,
          scene: ATTACHED,
        },
        NO_THUMBNAILS,
        Option.none(),
      ),
    );

    assert.deepStrictEqual(status, {
      headline: 'Waiting for you',
      isComplete: false,
      missing: ['Person photo'],
      next: 'Scene photo',
      summary: 'Still needed: Person photo',
    });
  });

  it.each<{
    readonly awaiting: DraftCardSource['awaiting'];
    readonly headline: string;
  }>([
    {
      awaiting: 'assistant',
      headline: 'Assistant is working',
    },
    {
      awaiting: 'result',
      headline: 'Generating',
    },
  ])('says "$headline" of a draft awaiting $awaiting', ({ awaiting, headline }) => {
    const status = draftCardStatus(
      draftCardOf(
        {
          ...DRAFT,
          awaiting,
          person: ATTACHED,
          scene: ATTACHED,
        },
        NO_THUMBNAILS,
        Option.none(),
      ),
    );

    assert.strictEqual(status.headline, headline);
    assert.isTrue(status.isComplete);
    assert.deepStrictEqual(status.missing, []);
    assert.strictEqual(status.summary, 'Next: Scene photo');
  });

  it.each<{
    readonly role: 'person' | 'scene';
    readonly source: DraftCardSource;
  }>([
    {
      role: 'scene',
      source: DRAFT,
    },
    {
      role: 'person',
      source: {
        ...DRAFT,
        nextStage: 'person',
        scene: ATTACHED,
      },
    },
  ])('asks for the $role photo while the next stage is the $role upload', ({ role, source }) => {
    const card = draftCardOf(source, NO_THUMBNAILS, Option.none());

    assert.deepStrictEqual(
      card.upload,
      UploadSlotSchema.cases.Photo.make({
        role,
      }),
    );
  });

  it('asks for no photo once the next stage is no upload', () => {
    const card = draftCardOf(
      {
        ...DRAFT,
        nextStage: 'pose',
        person: ATTACHED,
        scene: ATTACHED,
      },
      NO_THUMBNAILS,
      Option.none(),
    );

    assert.notProperty(card, 'upload');
  });

  it.each<{
    readonly nextStage: DraftCardSource['nextStage'];
  }>([
    {
      nextStage: 'scene',
    },
    {
      nextStage: 'pose',
    },
  ])('asks for the requested slot instead when the next stage is $nextStage', ({ nextStage }) => {
    const card = draftCardOf(
      {
        ...DRAFT,
        nextStage,
      },
      NO_THUMBNAILS,
      Option.some(OUTFIT_SLOT),
    );

    assert.deepStrictEqual(card.upload, OUTFIT_SLOT);
  });
});
