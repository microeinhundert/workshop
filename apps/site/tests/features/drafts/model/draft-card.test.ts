import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { draftCardStatus } from '#src/features/drafts/model/draft-card-status.ts';
import { draftCardOf, type DraftCardSource } from '#src/features/drafts/model/draft-card.ts';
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

describe('Draft card', () => {
  it('lists the chosen options in the order the questionnaire asks them, under the title of their stage', () => {
    const card = draftCardOf(DRAFT, {
      person: Option.none(),
      scene: Option.none(),
    });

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
        {
          person: Option.none(),
          scene: Option.none(),
        },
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
        {
          person: Option.none(),
          scene: Option.none(),
        },
      ),
    );

    assert.strictEqual(status.headline, headline);
    assert.isTrue(status.isComplete);
    assert.deepStrictEqual(status.missing, []);
    assert.strictEqual(status.summary, 'Next: Scene photo');
  });
});
