import { describe, it } from '@effect/vitest';
import { Array, Option, Result, Schema, String } from 'effect';
import { expect } from 'vite-plus/test';

import { CAPTION, layout } from '#tests/helpers/draft-inputs.ts';
import { type LayoutRow, LayoutRowSchema } from '@/features/drafts/model/layout-rows';
import { referenceImagesOf } from '@/features/drafts/model/reference-images';
import { requireReplacementLayout } from '@/features/drafts/model/replacement-layout';

/**
 * First row of the valid default layout: the reference person placed in the scene.
 */
const [PERSON_ROW] = layout();

/**
 * The images of a draft with a scene and person but no optional references.
 */
const PRIMARY_IMAGES = referenceImagesOf({ references: [] });

/**
 * Decodes the layout rows the last line of a provider prompt carries.
 */
const decodeLayoutLine = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Array(LayoutRowSchema)));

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
    ['Create <hair_1> in its target box', { desc: 'Hair to the knees', from: null, id: 'hair_1', src_bbox: null, tgt_bbox: [150, 330, 850, 680] }],
    ['Remove <lamp_1> from <ref_image_0> and restore the scene behind it', { desc: 'A floor lamp', from: 'ref_image_0', id: 'lamp_1', src_bbox: [0, 0, 100, 400], tgt_bbox: null }],
  ])('instructs the provider to %s', (instruction, row) => {
    expect(Result.map(promptOf([row]), String.includes(instruction))).toStrictEqual(Result.succeed(true));
  });
});
