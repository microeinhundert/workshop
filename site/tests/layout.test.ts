import { describe, it } from '@effect/vitest';
import { Array, Effect, Option, Result, Schema, String } from 'effect';
import { expect } from 'vite-plus/test';

import { requireReplacementLayout } from '@/features/drafts/model/layout';
import { requireLayoutRows } from '@/features/drafts/model/layout-guards';
import { type LayoutRow, LayoutRowSchema } from '@/features/drafts/model/layout-row';
import { referenceImagesOf } from '@/features/drafts/model/reference-images';

import { CAPTION, layout } from './helpers/images.ts';
import { studio } from './helpers/studio.ts';

/**
 * First row of the valid default layout: the reference person placed in the scene.
 */
const PERSON_ROW: LayoutRow = {
  desc: 'The reference person wearing a blue jacket',
  from: 'ref_image_1',
  id: 'person_1',
  src_bbox: [50, 100, 950, 900],
  tgt_bbox: [100, 300, 900, 700],
};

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

describe('Bounding-box validation', () => {
  it.each<readonly [string, readonly LayoutRow[]]>([
    ['empty layouts', []],
    ['reversed target coordinates', [{ ...PERSON_ROW, tgt_bbox: [200, 400, 100, 700] }]],
    ['source coordinates outside the grid', [{ ...PERSON_ROW, src_bbox: [0, 0, 1001, 1000] }]],
    ['unknown reference roles', [{ ...PERSON_ROW, from: 'ref_image_2' }]],
    ['non-canonical source tags', [{ ...PERSON_ROW, from: 'ref_image_01' }]],
    ['descriptions citing non-canonical tags', [{ ...PERSON_ROW, desc: 'The person from <ref_image_01>' }]],
    ['a source box on a synthesized region', [{ ...PERSON_ROW, from: null }]],
    ['fractional coordinates', [{ ...PERSON_ROW, tgt_bbox: [1.5, 0, 100, 100] }]],
    ['duplicate element IDs', [PERSON_ROW, PERSON_ROW]],
    ['preservation boxes', [{ desc: 'Preserve background', from: 'ref_image_0', id: 'keep_1', src_bbox: [0, 0, 200, 200], tgt_bbox: [0, 0, 200, 200] }]],
  ])('rejects %s', (_, invalid) => {
    expect(Result.isFailure(requireLayoutRows(invalid, PRIMARY_IMAGES))).toBe(true);
  });

  it.effect('rejects invalid layout updates before contacting BFL', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft } = yield* fixture.prepared;
      fixture.fetch.mockClear();
      const failure = yield* fixture.toolError('compose_update', { boxes: [], draft_id: draft.id });
      expect(failure.message).toBe('Save 1–64 measured bounding-box rows before generating');
      expect(fixture.requests('bfl.ai')).toHaveLength(0);
    });
  });
});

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
