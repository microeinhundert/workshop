import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import { typesMissingFrom } from '#src/features/global-shaders/api/cooked-shaders.ts';
import { LINUX, MAC } from '#src/shared/model/engine-platform.ts';
import { cookedText } from '#tests/helpers/cooked-shaders.ts';

/**
 * Writes a cooked file of the text and reads which of the types are missing from it, in pieces of the given size.
 */
const missing = Effect.fnUntraced(function* (text: string, types: readonly string[], chunkSize?: number) {
  const folder = yield* temporaryDirectory({
    'Mac/Engine/GlobalShaderCache-METAL_SM6.bin': text,
  });

  return yield* typesMissingFrom(
    {
      folder,
      platform: MAC,
    },
    types,
    chunkSize,
  );
});

layer(NodeServices.layer)('The cooked global shaders', (it) => {
  it.effect('hold a type under its whole name alone', () => {
    return Effect.gen(function* () {
      const types = yield* missing(cookedText(['FSmokeFillCS', 'FSmokeSeeCSOld', 'FOldSmokeCS']), ['FSmokeFillCS', 'FSmokeSeeCS', 'FSmokeCS']);

      assert.deepStrictEqual(types, ['FSmokeSeeCS', 'FSmokeCS']);
    });
  });

  it.effect('are read on Linux from the file of its own shader format', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'Linux/Engine/GlobalShaderCache-VULKAN_SM6.bin': cookedText(['FSmokeFillCS']),
      });

      const types = yield* typesMissingFrom(
        {
          folder,
          platform: LINUX,
        },
        ['FSmokeFillCS', 'FSmokeSeeCS'],
      );

      assert.deepStrictEqual(types, ['FSmokeSeeCS']);
    });
  });

  it.effect('hold a type whose name two pieces of the file share', () => {
    return Effect.gen(function* () {
      const types = yield* missing(cookedText(['FSmokeFillCS', 'FSmokeSeeCS']), ['FSmokeFillCS', 'FSmokeSeeCS', 'FSmokeSpreadCS'], 7);

      assert.deepStrictEqual(types, ['FSmokeSpreadCS']);
    });
  });

  it.effect('hold no type where the file is empty', () => {
    return Effect.gen(function* () {
      const types = yield* missing('', ['FSmokeFillCS']);

      assert.deepStrictEqual(types, ['FSmokeFillCS']);
    });
  });
});
