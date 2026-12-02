import { assert, describe, it } from '@effect/vitest';
import { Array, Option, pipe, Result, Schema, String } from 'effect';

import { FluxPromptLayoutSchema } from '#src/features/drafts/model/flux-prompt-layout.ts';
import { LayoutElementIdSchema } from '#src/features/drafts/model/layout-element-id.ts';
import type { LayoutRow } from '#src/features/drafts/model/layout-rows.ts';
import { requireReplacementLayout, type SceneFace } from '#src/features/drafts/model/replacement-layout.ts';
import { CAPTION, layout, PERSON_ROW, PRIMARY_IMAGES, REPLACEMENT_ROW } from '#tests/helpers/draft-inputs.ts';

/**
 * Decodes the layout rows the last line of a provider prompt carries, in the FLUX layout format.
 */
const decodeLayoutLine = Schema.decodeUnknownOption(FluxPromptLayoutSchema);

/**
 * The provider prompt of the default caption over the given layout rows, for a scene sent with or without a blurred
 * face.
 */
const requireReplacementPrompt = (boxes: readonly LayoutRow[], sceneFace: SceneFace = 'visible') => {
  return Result.map(
    requireReplacementLayout({
      boxes,
      prompt: CAPTION,
      referenceImages: PRIMARY_IMAGES,
    }),
    (replacement) => {
      return replacement.toPrompt(sceneFace);
    },
  );
};

/**
 * The layout rows on the last line of the default layout's provider prompt.
 */
const promptedRows = (prompt: string) => {
  return pipe(prompt, String.split('\n'), Array.lastNonEmpty, decodeLayoutLine);
};

/**
 * Whether a provider prompt asks to preserve or keep parts of the scene.
 */
const mentionsPreservation = (prompt: string) => {
  return /preserv|unchanged|keep the rest/iu.test(prompt);
};

describe('Replacement layout', () => {
  it('ends the provider prompt with the structured layout rows', () => {
    const prompt = requireReplacementPrompt(layout());

    assert.deepStrictEqual(Result.map(prompt, promptedRows), Result.succeed(Option.some(layout())));
  });

  it('labels the scene as image 1', () => {
    const prompt = requireReplacementPrompt(layout());

    assert.deepStrictEqual(Result.map(prompt, String.includes('<ref_image_0> (image 1)')), Result.succeed(true));
  });

  it('describes the edit without preservation instructions', () => {
    const prompt = requireReplacementPrompt(layout());

    assert.deepStrictEqual(Result.map(prompt, mentionsPreservation), Result.succeed(false));
  });

  it.each<{
    readonly instruction: string;
    readonly row: LayoutRow;
  }>([
    {
      instruction: 'Place <person_1> from <ref_image_1> in its target box',
      row: PERSON_ROW,
    },
    {
      instruction: 'Create <hair_1> in its target box',
      row: {
        desc: 'Hair to the knees',
        from: null,
        id: LayoutElementIdSchema.make('hair_1'),
        srcBbox: null,
        tgtBbox: [150, 330, 850, 680],
      },
    },
    {
      instruction: 'Remove <lamp_1> from <ref_image_0> and restore the scene behind it',
      row: {
        desc: 'A floor lamp',
        from: 'ref_image_0',
        id: LayoutElementIdSchema.make('lamp_1'),
        srcBbox: [0, 0, 100, 400],
        tgtBbox: null,
      },
    },
  ])('instructs the provider to $instruction', ({ instruction, row }) => {
    const prompt = requireReplacementPrompt([row]);

    assert.deepStrictEqual(Result.map(prompt, String.includes(instruction)), Result.succeed(true));
  });

  it('tells the model whose face is blurred when the scene face was blurred', () => {
    const prompt = Result.getOrThrow(requireReplacementPrompt([REPLACEMENT_ROW], 'blurred'));

    assert.include(prompt, 'The blurred face in <ref_image_0> (image 1) belongs to the person being replaced; their face and identity come from <ref_image_1> (image 2).');
  });

  it('says nothing about a blurred face for a scene sent as stored', () => {
    const prompt = Result.getOrThrow(requireReplacementPrompt([REPLACEMENT_ROW]));

    assert.notInclude(prompt, 'blurred face');
  });
});
