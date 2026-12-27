import { assert, describe, it } from '@effect/vitest';

import { AXE_OPTIONS, withoutRules } from '#src/shared/model/accessibility-rules.ts';

describe('The rules of axe', () => {
  it('take in the size of a target, which axe leaves out by itself', () => {
    assert.deepStrictEqual(AXE_OPTIONS.rules['target-size'], {
      enabled: true,
    });
  });

  it('leave out only what a setting cannot be asked', () => {
    assert.deepStrictEqual(withoutRules(['color-contrast']), {
      rules: {
        'color-contrast': {
          enabled: false,
        },
      },
    });
  });
});
