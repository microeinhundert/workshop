import { assert, describe, it } from '@effect/vitest';

import { emulatedCondition, type MediaFeatures, SYSTEM_FEATURES } from '#src/shared/model/media-features.ts';

/**
 * A story seen with higher contrast.
 */
const CONTRASTED: MediaFeatures = {
  ...SYSTEM_FEATURES,
  contrast: 'more',
};

/**
 * A story seen with reduced motion.
 */
const STILL: MediaFeatures = {
  ...SYSTEM_FEATURES,
  motion: 'reduce',
};

describe('emulatedCondition', () => {
  it('leaves a condition as it is written while every feature is the system’s', () => {
    assert.strictEqual(emulatedCondition('(prefers-contrast: more)', SYSTEM_FEATURES), '(prefers-contrast: more)');
  });

  it('makes what asks for higher contrast hold and what asks for its absence fail', () => {
    assert.strictEqual(emulatedCondition('screen and (prefers-contrast: more)', CONTRASTED), 'screen and (min-width: 0px)');
    assert.strictEqual(emulatedCondition('(prefers-contrast: no-preference)', CONTRASTED), '(max-width: 0px)');
    assert.strictEqual(emulatedCondition('(prefers-reduced-motion: reduce)', CONTRASTED), '(prefers-reduced-motion: reduce)');
  });

  it('makes what asks for reduced motion hold and what asks for its absence fail', () => {
    assert.strictEqual(emulatedCondition('(prefers-reduced-motion: reduce)', STILL), '(min-width: 0px)');
    assert.strictEqual(emulatedCondition('(prefers-reduced-motion)', STILL), '(min-width: 0px)');
    assert.strictEqual(emulatedCondition('(prefers-reduced-motion: no-preference)', STILL), '(max-width: 0px)');
  });
});
