import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { draftCardOf, type DraftCardSource } from '#src/features/drafts/model/draft-card.ts';
import { GENERATION_MODE_OPTIONS } from '#src/features/drafts/model/generation-mode.ts';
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
 * The options of a card for which the caller requested no upload slot.
 */
const PLAIN = {
  requested: Option.none(),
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
    const card = draftCardOf(DRAFT, NO_THUMBNAILS, PLAIN);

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
      PLAIN,
    );

    assert.deepStrictEqual(card.thumbnails, [
      {
        data: Uint8Array.of(1, 2, 3),
        mime: 'image/jpeg',
        role: 'scene',
      },
    ]);
  });

  it('tells which images are attached and how many references there are', () => {
    const card = draftCardOf(
      {
        ...DRAFT,
        references: [
          {
            ...ATTACHED,
            key: ReferenceKeySchema.make('outfit'),
            purpose: 'Use this outfit',
          },
        ],
        scene: ATTACHED,
      },
      NO_THUMBNAILS,
      PLAIN,
    );

    assert.deepStrictEqual(card.attachments, {
      person: false,
      references: 1,
      scene: true,
    });
  });

  it.each<{
    readonly nextStage: DraftCardSource['nextStage'];
  }>([
    {
      nextStage: 'scene',
    },
    {
      nextStage: 'person',
    },
    {
      nextStage: 'generationMode',
    },
  ])('takes the scene and person photos while the next stage is $nextStage', ({ nextStage }) => {
    const card = draftCardOf(
      {
        ...DRAFT,
        nextStage,
      },
      NO_THUMBNAILS,
      PLAIN,
    );

    assert.deepStrictEqual(card.photos, ['scene', 'person']);
  });

  it.each<{
    readonly nextStage: DraftCardSource['nextStage'];
  }>([
    {
      nextStage: 'pose',
    },
    {
      nextStage: 'reviewAndGenerate',
    },
  ])('takes no photo while the next stage is $nextStage', ({ nextStage }) => {
    const card = draftCardOf(
      {
        ...DRAFT,
        nextStage,
        person: ATTACHED,
        scene: ATTACHED,
      },
      NO_THUMBNAILS,
      PLAIN,
    );

    assert.deepStrictEqual(card.photos, []);
  });

  it('has no upload slot when the caller requested none', () => {
    const card = draftCardOf(DRAFT, NO_THUMBNAILS, PLAIN);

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
  ])('has the requested slot as its upload and takes no photo when the next stage is $nextStage', ({ nextStage }) => {
    const card = draftCardOf(
      {
        ...DRAFT,
        nextStage,
      },
      NO_THUMBNAILS,
      {
        ...PLAIN,
        requested: Option.some(OUTFIT_SLOT),
      },
    );

    assert.deepStrictEqual(card.upload, OUTFIT_SLOT);
    assert.deepStrictEqual(card.photos, []);
  });

  it('offers both generation modes while the next stage is the generation mode', () => {
    const card = draftCardOf(
      {
        ...DRAFT,
        nextStage: 'generationMode',
        person: ATTACHED,
        scene: ATTACHED,
      },
      NO_THUMBNAILS,
      PLAIN,
    );

    assert.deepStrictEqual(card.modes, GENERATION_MODE_OPTIONS);
  });

  it('offers no generation mode while the next stage is another', () => {
    const card = draftCardOf(
      {
        ...DRAFT,
        nextStage: 'pose',
      },
      NO_THUMBNAILS,
      PLAIN,
    );

    assert.deepStrictEqual(card.modes, []);
  });

  it('offers no generation mode when the caller asked for an upload slot', () => {
    const card = draftCardOf(
      {
        ...DRAFT,
        nextStage: 'generationMode',
      },
      NO_THUMBNAILS,
      {
        requested: Option.some(OUTFIT_SLOT),
      },
    );

    assert.deepStrictEqual(card.modes, []);
  });
});
