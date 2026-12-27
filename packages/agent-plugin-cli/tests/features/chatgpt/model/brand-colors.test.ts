import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { brandDiagnostics } from '#src/features/chatgpt/model/brand-colors.ts';
import { expectInterface } from '#tests/helpers/chatgpt-interface.ts';

describe('Brand colors', () => {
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
