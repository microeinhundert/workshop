import { assert, describe, it } from '@effect/vitest';
import { Result } from 'effect';

import { type LayoutRow, requireLayoutRows } from '#src/features/drafts/model/layout-rows.ts';
import { PERSON_ROW, PRIMARY_IMAGES } from '#tests/helpers/draft-inputs.ts';

describe('Bounding-box validation', () => {
  it.each<{
    readonly invalid: readonly LayoutRow[];
    readonly name: string;
  }>([
    {
      invalid: [],
      name: 'empty layouts',
    },
    {
      invalid: [
        {
          ...PERSON_ROW,
          tgtBbox: [200, 400, 100, 700],
        },
      ],
      name: 'reversed target coordinates',
    },
    {
      invalid: [
        {
          ...PERSON_ROW,
          srcBbox: [0, 0, 1001, 1000],
        },
      ],
      name: 'source coordinates outside the grid',
    },
    {
      invalid: [
        {
          ...PERSON_ROW,
          from: 'ref_image_2',
        },
      ],
      name: 'unknown reference roles',
    },
    {
      invalid: [
        {
          ...PERSON_ROW,
          from: 'ref_image_01',
        },
      ],
      name: 'non-canonical source tags',
    },
    {
      invalid: [
        {
          ...PERSON_ROW,
          desc: 'The person from <ref_image_01>',
        },
      ],
      name: 'descriptions citing non-canonical tags',
    },
    {
      invalid: [
        {
          ...PERSON_ROW,
          from: null,
        },
      ],
      name: 'a source box on a synthesized region',
    },
    {
      invalid: [
        {
          ...PERSON_ROW,
          tgtBbox: [1.5, 0, 100, 100],
        },
      ],
      name: 'fractional coordinates',
    },
    {
      invalid: [PERSON_ROW, PERSON_ROW],
      name: 'duplicate element IDs',
    },
    {
      invalid: [
        {
          desc: 'Preserve background',
          from: 'ref_image_0',
          id: 'keep_1',
          srcBbox: [0, 0, 200, 200],
          tgtBbox: [0, 0, 200, 200],
        },
      ],
      name: 'preservation boxes',
    },
  ])('rejects $name', ({ invalid }) => {
    const rows = requireLayoutRows(invalid, PRIMARY_IMAGES);

    assert.isTrue(Result.isFailure(rows));
  });
});
