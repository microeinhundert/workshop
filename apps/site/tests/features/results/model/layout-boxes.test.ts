import { assert, describe, it } from '@effect/vitest';

import { LayoutElementIdSchema } from '#src/features/drafts/model/layout-element-id.ts';
import { boxRect, layoutRowAnchor } from '#src/features/results/model/layout-boxes.ts';

describe('Layout boxes', () => {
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
