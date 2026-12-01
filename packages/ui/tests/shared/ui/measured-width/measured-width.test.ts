import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';

import { MeasuredWidthModel } from '#src/shared/ui/measured-width/measured-width-messages.ts';
import { MeasuredWidth } from '#src/shared/ui/measured-width/measured-width.ts';

/**
 * The width the frame under test is taken to have until it is measured.
 */
const ESTIMATED = {
  estimatedWidth: 1000,
};

describe('Measured width', () => {
  it('lays out by the estimated width until its frame is measured', () => {
    const measuredWidth = Story.parts(MeasuredWidth, {
      model: MeasuredWidthModel.make({
        width: null,
      }),
      props: ESTIMATED,
    });

    assert.strictEqual(measuredWidth.width, 1000);
  });

  it('lays out by the width its frame was measured at', () => {
    const measuredWidth = Story.parts(MeasuredWidth, {
      model: MeasuredWidthModel.make({
        width: 808,
      }),
      props: ESTIMATED,
    });

    assert.strictEqual(measuredWidth.width, 808);
  });
});
