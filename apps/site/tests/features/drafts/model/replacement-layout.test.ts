import { assert, describe, it } from '@effect/vitest';
import { Array, Option, Result, Schema, String } from 'effect';

import { FluxPromptLayoutSchema } from '#src/features/drafts/model/flux-prompt-layout.ts';
import type { LayoutRow } from '#src/features/drafts/model/layout-rows.ts';
import { requireReplacementLayout } from '#src/features/drafts/model/replacement-layout.ts';
import { CAPTION, layout, PERSON_ROW, PRIMARY_IMAGES } from '#tests/helpers/draft-inputs.ts';

/**
 * Decodes the layout rows the last line of a provider prompt carries, in the FLUX layout format.
 */
const decodeLayoutLine = Schema.decodeUnknownOption(FluxPromptLayoutSchema);

/**
 * The provider prompt of the default caption over the given layout rows.
 */
const promptOf = (boxes: readonly LayoutRow[]) => {
  return Result.map(
    requireReplacementLayout({
      boxes,
      prompt: CAPTION,
      referenceImages: PRIMARY_IMAGES,
    }),
    (replacement) => {
      return replacement.toPrompt();
    },
  );
};

/**
 * The layout rows on the last line of the default layout's provider prompt.
 */
const promptedRows = (prompt: string) => {
  return Option.flatMap(Array.last(String.split(prompt, '\n')), decodeLayoutLine);
};

/**
 * Whether a provider prompt asks to preserve or keep parts of the scene.
 */
const mentionsPreservation = (prompt: string) => {
  return /preserv|unchanged|keep the rest/iu.test(prompt);
};

describe('Replacement layout', () => {
  it('ends the provider prompt with the structured layout rows', () => {
    const prompt = promptOf(layout());

    assert.deepStrictEqual(Result.map(prompt, promptedRows), Result.succeed(Option.some(layout())));
  });

  it('labels the scene as image 1', () => {
    const prompt = promptOf(layout());

    assert.deepStrictEqual(Result.map(prompt, String.includes('<ref_image_0> (image 1)')), Result.succeed(true));
  });

  it('describes the edit without preservation instructions', () => {
    const prompt = promptOf(layout());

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
        id: 'hair_1',
        srcBbox: null,
        tgtBbox: [150, 330, 850, 680],
      },
    },
    {
      instruction: 'Remove <lamp_1> from <ref_image_0> and restore the scene behind it',
      row: {
        desc: 'A floor lamp',
        from: 'ref_image_0',
        id: 'lamp_1',
        srcBbox: [0, 0, 100, 400],
        tgtBbox: null,
      },
    },
  ])('instructs the provider to $instruction', ({ instruction, row }) => {
    const prompt = promptOf([row]);

    assert.deepStrictEqual(Result.map(prompt, String.includes(instruction)), Result.succeed(true));
  });
});
