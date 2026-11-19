import { describe, it } from '@effect/vitest';
import { Effect, Result } from 'effect';
import { expect } from 'vite-plus/test';

import { layout } from '#tests/helpers/draft-inputs.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { type LayoutRow, requireLayoutRows } from '@/features/drafts/model/layout-rows';
import { referenceImagesOf } from '@/features/drafts/model/reference-images';

/**
 * First row of the valid default layout: the reference person placed in the scene.
 */
const [PERSON_ROW] = layout();

/**
 * The images of a draft with a scene and person but no optional references.
 */
const PRIMARY_IMAGES = referenceImagesOf({ references: [] });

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
