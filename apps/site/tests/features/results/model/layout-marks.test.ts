import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import type { PromptLayoutRow } from '#src/features/drafts/model/flux-prompt-layout.ts';
import { LayoutElementIdSchema } from '#src/features/drafts/model/layout-element-id.ts';
import { layoutMarks, layoutTone, numberedRow, numberedRows } from '#src/features/results/model/layout-marks.ts';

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

  it('places each box in the pixels of the image with rounded corners and its marker, sized by the width, tucked into its top-left corner', () => {
    const marks = layoutMarks(LAYOUT, IMAGE);

    assert.deepStrictEqual(
      Array.head(marks),
      Option.some({
        corner: 15.6,
        id: LayoutElementIdSchema.make('person_1'),
        marker: {
          cx: 139,
          cy: 539,
          radius: 26,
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
    const nested = [layoutRow('person_1', [100, 300, 900, 700]), layoutRow('hair_1', [110, 320, 850, 680])];

    const markers = Array.map(layoutMarks(nested, IMAGE), ({ marker }) => {
      return marker;
    });

    assert.deepStrictEqual(markers, [
      {
        cx: 339,
        cy: 239,
        radius: 26,
      },
      {
        cx: 424,
        cy: 259,
        radius: 26,
      },
    ]);
  });

  it('rounds the corners of a small box by no more than a quarter of its shorter side', () => {
    const corners = Array.map(layoutMarks([layoutRow('ring_1', [500, 500, 510, 600])], IMAGE), ({ corner }) => {
      return corner;
    });

    assert.deepStrictEqual(corners, [5]);
  });

  it('gives each number a hue of its own and repeats the hues once every one is taken', () => {
    assert.deepStrictEqual(Array.map([1, 2, 5, 6], layoutTone), [
      {
        '--layout-tone': 'var(--color-layout-first)',
      },
      {
        '--layout-tone': 'var(--color-layout-second)',
      },
      {
        '--layout-tone': 'var(--color-layout-fifth)',
      },
      {
        '--layout-tone': 'var(--color-layout-first)',
      },
    ]);
  });
});
