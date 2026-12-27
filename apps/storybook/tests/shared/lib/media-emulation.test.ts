import { assert, describe, it } from '@effect/vitest';

import { emulateInStylesheets } from '#src/shared/lib/media-emulation.ts';
import { type MediaFeatures, SYSTEM_FEATURES } from '#src/shared/model/media-features.ts';

/**
 * A story seen with higher contrast.
 */
const CONTRASTED: MediaFeatures = {
  ...SYSTEM_FEATURES,
  contrast: 'more',
};

/**
 * A media rule that asks for higher contrast.
 */
const contrastRule = () => {
  return {
    cssText: '',
    media: {
      mediaText: '(prefers-contrast: more)',
    },
  };
};

describe('emulateInStylesheets', () => {
  it('makes a media rule hold, one nested in another rule too, and gives it its condition back', () => {
    const top = contrastRule();
    const nested = contrastRule();

    const page = {
      styleSheets: [
        {
          cssRules: [
            top,
            {
              cssRules: [nested],
              cssText: '',
            },
          ],
        },
      ],
    };

    emulateInStylesheets(page, CONTRASTED);
    assert.deepStrictEqual([top.media.mediaText, nested.media.mediaText], ['(min-width: 0px)', '(min-width: 0px)']);

    emulateInStylesheets(page, SYSTEM_FEATURES);
    assert.deepStrictEqual([top.media.mediaText, nested.media.mediaText], ['(prefers-contrast: more)', '(prefers-contrast: more)']);
  });

  it('passes over a stylesheet whose rules the page may not read', () => {
    const rule = contrastRule();

    const page = {
      styleSheets: [
        {
          get cssRules(): never {
            throw new DOMException('Cannot access rules', 'SecurityError');
          },
        },
        {
          cssRules: [rule],
        },
      ],
    };

    emulateInStylesheets(page, CONTRASTED);
    assert.strictEqual(rule.media.mediaText, '(min-width: 0px)');
  });
});
