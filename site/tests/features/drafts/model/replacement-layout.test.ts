import { describe, it } from '@effect/vitest';
import { Array, Option, Result, Schema, String } from 'effect';
import { expect } from 'vite-plus/test';

import { CAPTION, layout, PERSON_ROW, PRIMARY_IMAGES } from '#tests/helpers/draft-inputs.ts';
import { FluxPromptLayoutSchema } from '@/features/drafts/model/flux-prompt-layout';
import type { LayoutRow } from '@/features/drafts/model/layout-rows';
import { requireReplacementLayout } from '@/features/drafts/model/replacement-layout';

/**
 * Decodes the layout rows the last line of a provider prompt carries, in the FLUX layout format.
 */
const decodeLayoutLine = Schema.decodeUnknownOption(FluxPromptLayoutSchema);

/**
 * The provider prompt of the default caption over the given layout rows.
 */
const promptOf = (boxes: readonly LayoutRow[]) => {
  return Result.map(requireReplacementLayout({ boxes, prompt: CAPTION, referenceImages: PRIMARY_IMAGES }), (replacement) => {
    return replacement.toPrompt();
  });
};

/**
 * The layout rows on the last line of the default layout's provider prompt.
 */
const promptedRows = (prompt: string) => {
  return Option.flatMap(Array.last(String.split(prompt, '\n')), decodeLayoutLine);
};

describe('Provider prompt assembly', () => {
  it('ends with the structured layout rows', () => {
    expect(Result.map(promptOf(layout()), promptedRows)).toStrictEqual(Result.succeed(Option.some(layout())));
  });

  it('labels the scene as image 1', () => {
    expect(Result.map(promptOf(layout()), String.includes('<ref_image_0> (image 1)'))).toStrictEqual(Result.succeed(true));
  });

  it('describes the edit without preservation instructions', () => {
    expect(
      Result.map(promptOf(layout()), (prompt) => {
        return /preserv|unchanged|keep the rest/iu.test(prompt);
      }),
    ).toStrictEqual(Result.succeed(false));
  });

  it.each<readonly [string, LayoutRow]>([
    ['Place <person_1> from <ref_image_1> in its target box', PERSON_ROW],
    ['Create <hair_1> in its target box', { desc: 'Hair to the knees', from: null, id: 'hair_1', srcBbox: null, tgtBbox: [150, 330, 850, 680] }],
    ['Remove <lamp_1> from <ref_image_0> and restore the scene behind it', { desc: 'A floor lamp', from: 'ref_image_0', id: 'lamp_1', srcBbox: [0, 0, 100, 400], tgtBbox: null }],
  ])('instructs the provider to %s', (instruction, row) => {
    expect(Result.map(promptOf([row]), String.includes(instruction))).toStrictEqual(Result.succeed(true));
  });
});
