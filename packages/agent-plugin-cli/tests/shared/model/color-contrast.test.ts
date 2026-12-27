import { assert, describe, it } from '@effect/vitest';

import { contrastRatio, HEX_COLOR } from '#src/shared/model/color-contrast.ts';

describe('Color contrast', () => {
  it('is 21 for black on white and 1 for equal colors', () => {
    assert.closeTo(contrastRatio('#000000', '#FFFFFF'), 21, 0.001);
    assert.closeTo(contrastRatio('#FFFFFF', '#000000'), 21, 0.001);
    assert.closeTo(contrastRatio('#336699', '#336699'), 1, 0.001);
  });

  it('reads dark channels linearly and bright ones with the gamma curve', () => {
    assert.isBelow(contrastRatio('#010101', '#000000'), 1.01);
    assert.isAbove(contrastRatio('#808080', '#000000'), 5);
  });

  it('matches six-digit hex colors only', () => {
    assert.isTrue(HEX_COLOR.test('#1ABCFe'));
    assert.isFalse(HEX_COLOR.test('#1ABC'));
    assert.isFalse(HEX_COLOR.test('1ABCFE'));
  });
});
