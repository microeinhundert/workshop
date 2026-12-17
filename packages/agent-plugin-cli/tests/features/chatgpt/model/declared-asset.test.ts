import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, pipe, Result, type Schema } from 'effect';

import { requireDeclaredImage } from '#src/features/chatgpt/model/declared-asset.ts';
import type { PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { pngBytes, svgBytes } from '#tests/helpers/image-bytes.ts';
import { snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

/**
 * The rule of a declared logo at the plugin root.
 */
const RULE = {
  base: '',
  file: 'plugin.json',
  label: 'interface.logo',
  rootPrefix: true,
};

/**
 * The diagnostic of a declared image that is refused.
 */
const failureOf = (snapshot: PluginSnapshot, value: Schema.Json) => {
  return pipe(requireDeclaredImage(snapshot, RULE, value), Result.getFailure, Option.getOrThrow);
};

describe('requireDeclaredImage', () => {
  it.effect('reads the image a declared path names', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf({
        'assets/logo.png': pngBytes(64, 64),
        'assets/logo.svg': svgBytes(96, 96),
      });

      assert.deepStrictEqual(
        requireDeclaredImage(snapshot, RULE, './assets/logo.png'),
        Result.succeed({
          format: 'png',
          height: 64,
          width: 64,
        }),
      );
      assert.deepStrictEqual(
        requireDeclaredImage(snapshot, RULE, './assets/logo.svg'),
        Result.succeed({
          format: 'svg',
          height: 96,
          width: 96,
        }),
      );
    });
  });

  it.effect('reports an invalid path, a missing entry and a folder', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf({
        'assets/logo.png': pngBytes(64, 64),
      });

      assert.strictEqual(failureOf(snapshot, 7).code, 'declared_asset_path_wrong_type');
      assert.strictEqual(failureOf(snapshot, './assets/none.png').code, 'declared_asset_file_missing');
      assert.strictEqual(failureOf(snapshot, './assets').code, 'declared_asset_not_regular_file');
      assert.strictEqual(failureOf(snapshot, 'assets/logo.png').code, 'branding_asset_path_missing_root_prefix');
    });
  });

  it.effect('reports an image problem on the image path with the field label', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf({
        'assets/wide.png': pngBytes(64, 48),
      });

      assert.deepStrictEqual(failureOf(snapshot, './assets/wide.png'), {
        code: 'raster_image_not_square',
        file: 'assets/wide.png',
        message: 'interface.logo must be square, not 64x48',
        severity: 'error',
      });
    });
  });
});
