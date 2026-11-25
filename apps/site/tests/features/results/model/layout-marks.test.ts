import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import type { PromptLayoutRow } from '#src/features/drafts/model/flux-prompt-layout.ts';
import { LayoutElementIdSchema } from '#src/features/drafts/model/layout-element-id.ts';
import { layoutMarks, numberedRow, numberedRows } from '#src/features/results/model/layout-marks.ts';

/**
 * A layout row with the given id that places its element in the given box, or removes it without one.
 */
const layoutRow = (id: string, tgtBbox: PromptLayoutRow['tgtBbox']): PromptLayoutRow => {
  return {
    desc: `The ${id}`,
    from: null,
    id: LayoutElementIdSchema.make(id),
    srcBbox: null,
    tgtBbox,
  };
};

/**
 * The box the rows that place an element share.
 */
const TARGET: PromptLayoutRow['tgtBbox'] = [250, 100, 750, 600];

/**
 * Seven rows; the third removes its element.
 */
const LAYOUT = [layoutRow('person_1', TARGET), layoutRow('hair_1', TARGET), layoutRow('hat_1', null), layoutRow('bag_1', TARGET), layoutRow('dog_1', TARGET), layoutRow('tree_1', TARGET), layoutRow('lamp_1', TARGET)];

/**
 * The dimensions of the image the layout places its elements in.
 */
const IMAGE = {
  height: 2000,
  width: 1000,
};

describe('Layout marks', () => {
  it('numbers the rows from one in the order of the prompt', () => {
    const numbers = Array.map(numberedRows(LAYOUT), ({ number }) => {
      return number;
    });

    assert.deepStrictEqual(numbers, [1, 2, 3, 4, 5, 6, 7]);
  });

  it('finds the numbered row a tag names', () => {
    const found = Option.map(numberedRow(LAYOUT, 'bag_1'), ({ number }) => {
      return number;
    });

    assert.deepStrictEqual(found, Option.some(4));
  });

  it('finds no row for a tag that names none', () => {
    assert.isTrue(Option.isNone(numberedRow(LAYOUT, 'cat_1')));
  });

  it('places each box in the pixels of the image with brackets at its corners and its marker tucked into its top-left corner', () => {
    const marks = layoutMarks(LAYOUT, IMAGE);

    assert.deepStrictEqual(
      Array.head(marks),
      Option.some({
        brackets: 'M100,602.4V500H202.4M497.6,500H600V602.4M600,1397.6V1500H497.6M202.4,1500H100V1397.6',
        id: LayoutElementIdSchema.make('person_1'),
        marker: {
          cx: 196,
          cy: 596,
          radius: 64,
        },
        number: 1,
        rect: {
          height: 1000,
          width: 500,
          x: 100,
          y: 500,
        },
      }),
    );
  });

  it('draws no box for a row that removes its element, keeping the numbers of the rows', () => {
    const numbers = Array.map(layoutMarks(LAYOUT, IMAGE), ({ number }) => {
      return number;
    });

    assert.deepStrictEqual(numbers, [1, 2, 4, 5, 6, 7]);
  });

  it('moves the marker of a box along its top edge when it would cover the marker of a box before it', () => {
    const nested = [layoutRow('person_1', [100, 300, 900, 700]), layoutRow('hair_1', [150, 330, 850, 680])];

    const markers = Array.map(layoutMarks(nested, IMAGE), ({ marker }) => {
      return marker;
    });

    assert.deepStrictEqual(markers, [
      {
        cx: 396,
        cy: 296,
        radius: 64,
      },
      {
        cx: 579.6,
        cy: 396,
        radius: 64,
      },
    ]);
  });
});
