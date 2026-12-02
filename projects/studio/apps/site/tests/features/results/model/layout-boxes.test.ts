import { assert, describe, it } from '@effect/vitest';

import { LayoutElementIdSchema } from '#src/features/drafts/model/layout-element-id.ts';
import { boxPlacement, boxRect, layoutRowAnchor } from '#src/features/results/model/layout-boxes.ts';

describe('Layout boxes', () => {
  it('places a box on the image as it is drawn as percentages of its sides', () => {
    const placement = boxPlacement(
      {
        height: 1000,
        width: 250,
        x: 100,
        y: 500,
      },
      {
        height: 2000,
        width: 1000,
      },
    );

    assert.deepStrictEqual(placement, {
      height: '50%',
      left: '10%',
      top: '25%',
      width: '25%',
    });
  });

  it('places a box of the layout grid in the pixels of the image', () => {
    const rect = boxRect([250, 100, 750, 600], {
      height: 2000,
      width: 1000,
    });

    assert.deepStrictEqual(rect, {
      height: 1000,
      width: 500,
      x: 100,
      y: 500,
    });
  });

  it('anchors a layout row on the details page by its id', () => {
    assert.strictEqual(layoutRowAnchor(LayoutElementIdSchema.make('person_1')), 'layout-person_1');
  });
});
