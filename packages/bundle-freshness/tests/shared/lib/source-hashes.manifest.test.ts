import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Layer, pipe, String } from 'effect';
import { Digest } from 'effect/crypto';

import { sourceHashes } from '#src/shared/lib/source-hashes.ts';

/**
 * A package manifest as the kit's own: what the bundle reads and what only the tooling reads.
 */
const MANIFEST = '{ "name": "kit", "version": "1.0.0", "scripts": { "test": "vp test" }, "devDependencies": { "vitest": "1.0.0" } }';

/**
 * The hashes of a package whose only source is a manifest of the given text.
 */
const manifestHashes = Effect.fnUntraced(function* (manifest: string) {
  const root = yield* temporaryDirectory({
    'package.json': manifest,
  });

  return yield* sourceHashes(root, ['package.json']);
});

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))('The hashes of the package manifest', (it) => {
  it.effect('stay the same when only its scripts or devDependencies change, which the bundle never reads', () => {
    return Effect.gen(function* () {
      const before = yield* manifestHashes(MANIFEST);

      const after = yield* manifestHashes('{ "name": "kit", "version": "1.0.0", "scripts": { "test": "vp test run" }, "devDependencies": { "vitest": "2.0.0" } }');

      assert.strictEqual(after, before);
    });
  });

  it.effect('change when its version changes, which the bundle carries', () => {
    return Effect.gen(function* () {
      const before = yield* manifestHashes(MANIFEST);

      const after = yield* manifestHashes(pipe(MANIFEST, String.replace('"version": "1.0.0"', '"version": "1.0.1"')));

      assert.notStrictEqual(after, before);
    });
  });

  it.effect('read a manifest that is not JSON as its bytes, so the build still records it', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'package.json': '{',
      });

      const before = yield* sourceHashes(root, ['package.json']);
      yield* writeFiles(root, {
        'package.json': '{ ',
      });
      const after = yield* sourceHashes(root, ['package.json']);

      assert.notStrictEqual(after, before);
    });
  });
});
