import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { brandDiagnostics, contrastRatio, HEX_COLOR } from '#src/features/chatgpt/model/brand-colors.ts';
import { expectInterface } from '#tests/helpers/interface-check.ts';

describe('Brand colors', () => {
  describe('contrastRatio', () => {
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

  describe('brandDiagnostics', () => {
    it('accepts a listing without brand colors', () => {
      assert.deepStrictEqual(brandDiagnostics('plugin.json', {}), []);
    });

    it('names the ratio it found', () => {
      const diagnostics = brandDiagnostics('plugin.json', {
        brandColor: '#FFFFFF',
      });

      assert.strictEqual(diagnostics.length, 1);
      assert.strictEqual(diagnostics[0]?.code, 'plugin_brand_color_contrast');
      assert.include(diagnostics[0]?.message, 'not 1.00:1');
    });
  });

  describe('brand colors in a listing', () => {
    it.effect('reports a malformed color and no contrast for it', () => {
      return expectInterface({
        expected: ['plugin_brand_color_format', 'plugin_brand_color_dark_wrong_type'],
        fields: {
          brandColor: 'red',
          brandColorDark: 7,
        },
        unexpected: ['plugin_brand_color_contrast', 'plugin_brand_color_dark_contrast'],
      });
    });

    it.effect('requires contrast against white for the light color', () => {
      return Effect.gen(function* () {
        yield* expectInterface({
          expected: ['plugin_brand_color_contrast'],
          fields: {
            brandColor: '#F0F0F0',
          },
        });
        yield* expectInterface({
          fields: {
            brandColor: '#1ABCFE',
          },
          unexpected: ['plugin_brand_color_contrast'],
        });
      });
    });

    it.effect('requires contrast against the dark gray for the dark color', () => {
      return Effect.gen(function* () {
        yield* expectInterface({
          expected: ['plugin_brand_color_dark_contrast'],
          fields: {
            brandColorDark: '#222222',
          },
        });
        yield* expectInterface({
          fields: {
            brandColorDark: '#FFFFFF',
          },
          unexpected: ['plugin_brand_color_dark_contrast'],
        });
      });
    });
  });
});
