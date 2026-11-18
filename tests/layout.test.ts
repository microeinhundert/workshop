import { Result } from 'effect';
import { describe, expect, it } from 'vite-plus/test';

import { requireLayoutRows } from '@/features/drafts/model/layout-guards';
import type { CompositionRecord } from '@/shared/model/types';

import { layout } from './helpers/images.ts';
import { studio } from './helpers/studio.ts';

/**
 * First row of the valid default layout.
 */
const [PERSON_ROW] = layout();

describe('Bounding-box validation', () => {
  it.each<readonly [string, CompositionRecord['boxes']]>([
    ['empty layouts', []],
    ['reversed target coordinates', [{ ...PERSON_ROW, tgt_bbox: [200, 400, 100, 700] }]],
    ['source coordinates outside the grid', [{ ...PERSON_ROW, src_bbox: [0, 0, 1001, 1000] }]],
    ['unknown reference roles', [{ ...PERSON_ROW, from: 'ref_image_2' }]],
    ['a source box on a synthesized region', [{ ...PERSON_ROW, from: null }]],
    ['fractional coordinates', [{ ...PERSON_ROW, tgt_bbox: [1.5, 0, 100, 100] }]],
    ['duplicate element IDs', [PERSON_ROW, PERSON_ROW]],
    ['preservation boxes', [{ desc: 'Preserve background', from: 'ref_image_0', id: 'keep_1', src_bbox: [0, 0, 200, 200], tgt_bbox: [0, 0, 200, 200] }]],
  ])('rejects %s', (_, invalid) => {
    expect(Result.isFailure(requireLayoutRows(invalid))).toBe(true);
  });

  it('rejects invalid layout updates before contacting BFL', async () => {
    const fixture = studio();
    const { draft } = await fixture.prepared();
    fixture.fetch.mockClear();
    const response = await fixture.api('compose_update', { boxes: [], draft_id: draft.id });
    expect(response.status).toBe(400);
    expect(fixture.requests('bfl.ai')).toHaveLength(0);
  });
});
