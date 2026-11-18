import { describe, expect, it } from 'vite-plus/test';

import { validateRows } from '@/features/drafts/model/layout-guards';

import { layout } from './helpers/images';
import { studio } from './helpers/studio';

describe('Bounding-box validation', () => {
  it.each<[string, () => unknown[]]>([
    [
      'empty layouts',
      () => {
        return [];
      },
    ],
    [
      'reversed target coordinates',
      () => {
        return [{ ...layout()[0], tgt_bbox: [200, 400, 100, 700] }];
      },
    ],
    [
      'source coordinates outside the grid',
      () => {
        return [{ ...layout()[0], src_bbox: [0, 0, 1001, 1000] }];
      },
    ],
    [
      'unknown reference roles',
      () => {
        return [{ ...layout()[0], from: 'ref_image_2' }];
      },
    ],
    [
      'a source box on a synthesized region',
      () => {
        return [{ ...layout()[0], from: null }];
      },
    ],
    [
      'fractional coordinates',
      () => {
        return [{ ...layout()[0], tgt_bbox: [1.5, 0, 100, 100] }];
      },
    ],
    [
      'duplicate element IDs',
      () => {
        return [layout()[0], layout()[0]];
      },
    ],
    [
      'preservation boxes',
      () => {
        return [
          {
            desc: 'Preserve background',
            from: 'ref_image_0',
            id: 'keep_1',
            src_bbox: [0, 0, 200, 200],
            tgt_bbox: [0, 0, 200, 200],
          },
        ];
      },
    ],
  ])('rejects %s', (_, invalid) => {
    expect(validateRows(invalid() as Parameters<typeof validateRows>[0])._tag).toBe('Failure');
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
