import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateRows } from '../worker/domain/layout.ts';
import { layout } from './helpers/images.mjs';
import { studio } from './helpers/studio.mjs';

describe('Bounding-box validation', () => {
  for (const [name, invalid] of [
    ['empty layouts', () => []],
    [
      'reversed target coordinates',
      () => [{ ...layout()[0], tgt_bbox: [200, 400, 100, 700] }],
    ],
    [
      'source coordinates outside the grid',
      () => [{ ...layout()[0], src_bbox: [0, 0, 1001, 1000] }],
    ],
    ['unknown reference roles', () => [{ ...layout()[0], from: 'ref_image_2' }]],
    ['a source box on a synthesized region', () => [{ ...layout()[0], from: null }]],
    [
      'fractional coordinates',
      () => [{ ...layout()[0], tgt_bbox: [1.5, 0, 100, 100] }],
    ],
    ['duplicate element IDs', () => [layout()[0], layout()[0]]],
    [
      'preservation boxes',
      () => [
        {
          id: 'keep_1',
          from: 'ref_image_0',
          src_bbox: [0, 0, 200, 200],
          tgt_bbox: [0, 0, 200, 200],
          desc: 'Preserve background',
        },
      ],
    ],
  ]) {
    it(`rejects ${name}`, () => {
      assert.equal(validateRows(invalid())._tag, 'Failure');
    });
  }

  it('rejects invalid layout updates before contacting BFL', async (t) => {
    const f = studio(t);
    const { draft } = await f.prepared();
    f.fetch.mock.resetCalls();
    const response = await f.api('compose_update', { draft_id: draft.id, boxes: [] });
    assert.equal(response.status, 400);
    assert.equal(f.requests('bfl.ai').length, 0);
  });
});
