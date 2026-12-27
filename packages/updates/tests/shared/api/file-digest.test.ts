import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { ByteSize, Effect, Layer, Path, String } from 'effect';
import { Digest } from 'effect/crypto';

import { fileSha256 } from '#src/shared/api/file-digest.ts';

/**
 * How many letters fill two whole pieces of a file and a part of a third.
 */
const THREE_PIECES = ByteSize.toNumberUnsafe(ByteSize.mebibytes(2)) + 1;

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))('fileSha256', (it) => {
  it.effect.each([
    {
      text: '',
      title: 'an empty file',
    },
    {
      text: 'abc',
      title: 'a short file',
    },
    {
      text: String.repeat('a', THREE_PIECES),
      title: 'a file read in several pieces',
    },
  ])('hashes $title as Web Crypto hashes its bytes', ({ text }) => {
    return Effect.gen(function* () {
      const digest = yield* Digest.Digest;
      const path = yield* Path.Path;

      const folder = yield* temporaryDirectory({
        file: text,
      });

      const found = yield* fileSha256(path.join(folder, 'file'));
      const expected = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(text));

      assert.strictEqual(found, expected);
    });
  });
});
