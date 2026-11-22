import { assert, describe, it } from '@effect/vitest';
import { Option, Result } from 'effect';

import { LayoutElementIdSchema } from '#src/features/drafts/model/layout-element-id.ts';
import { type LayoutRow, requireLayoutRows } from '#src/features/drafts/model/layout-rows.ts';
import { PERSON_ROW, PRIMARY_IMAGES, REPLACEMENT_ROW } from '#tests/helpers/draft-inputs.ts';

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
          id: LayoutElementIdSchema.make('keep_1'),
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

  it('keeps the face box of the replacement row', () => {
    const rows = requireLayoutRows([REPLACEMENT_ROW], PRIMARY_IMAGES);

    assert.deepStrictEqual(rows, Result.succeed([REPLACEMENT_ROW]));
  });

  it('accepts a face box that reaches just past the target box', () => {
    const rows = requireLayoutRows(
      [
        {
          ...REPLACEMENT_ROW,
          faceBbox: [90, 400, 260, 560],
        },
      ],
      PRIMARY_IMAGES,
    );

    assert.isTrue(Result.isSuccess(rows));
  });

  it.each<{
    readonly invalid: LayoutRow;
    readonly message: RegExp;
    readonly name: string;
  }>([
    {
      invalid: {
        ...PERSON_ROW,
        faceBbox: [150, 420, 330, 580],
      },
      message: /only on the person_1 replacement row/u,
      name: 'a face box on a row taken from a reference',
    },
    {
      invalid: {
        ...REPLACEMENT_ROW,
        id: LayoutElementIdSchema.make('hair_1'),
      },
      message: /only on the person_1 replacement row/u,
      name: 'a face box on another synthesized row',
    },
    {
      invalid: {
        ...REPLACEMENT_ROW,
        faceBbox: [20, 420, 200, 580],
      },
      message: /inside the tgtBbox/u,
      name: 'a face box outside the target box',
    },
    {
      invalid: {
        ...REPLACEMENT_ROW,
        faceBbox: [150, 420, 200, 480],
      },
      message: /too small/u,
      name: 'a face box under 1% of the image',
    },
    {
      invalid: {
        ...REPLACEMENT_ROW,
        faceBbox: [330, 420, 150, 580],
      },
      message: /positive area/u,
      name: 'an inverted face box',
    },
  ])('rejects $name', ({ invalid, message }) => {
    const rows = requireLayoutRows([invalid], PRIMARY_IMAGES);

    const failure = Result.getFailure(rows);

    assert.isTrue(
      Option.exists(failure, ({ message: text }) => {
        return message.test(text);
      }),
    );
  });
});
