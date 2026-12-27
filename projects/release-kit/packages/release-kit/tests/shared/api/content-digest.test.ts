import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Layer, Path, pipe, String } from 'effect';
import { Digest } from 'effect/crypto';

import { fileDigest, startContentHash } from '#src/shared/api/content-digest.ts';

/**
 * Text of several of the pieces a file is read in, each piece another text.
 */
const LONG_TEXT = pipe('the packed widgets, ', String.repeat(20_000));

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))('Content digests', (it) => {
  it.effect.each([
    {
      text: '',
      title: 'an empty file',
    },
    {
      text: 'tarball',
      title: 'a file of one piece',
    },
    {
      text: LONG_TEXT,
      title: 'a file of several pieces',
    },
  ])('digests $title as Web Crypto digests its whole contents', ({ text }) => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const digest = yield* Digest.Digest;

      const root = yield* temporaryDirectory({
        'widgets.tgz': text,
      });

      const expected = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(text));
      const found = yield* fileDigest(path.join(root, 'widgets.tgz'));

      assert.strictEqual(found, `sha256:${expected}`);
    });
  });

  it.effect('gives the digest of what was added so far, and takes more after it', () => {
    return Effect.gen(function* () {
      const digest = yield* Digest.Digest;
      const encoder = new TextEncoder();
      const hash = yield* startContentHash;

      yield* hash.add(encoder.encode('tar'));

      const begun = yield* hash.digest;

      yield* hash.add(encoder.encode('ball'));

      const whole = yield* hash.digest;
      const expectedBegun = yield* digest.digestHex(Digest.sha256, encoder.encode('tar'));
      const expectedWhole = yield* digest.digestHex(Digest.sha256, encoder.encode('tarball'));

      assert.strictEqual(begun, `sha256:${expectedBegun}`);
      assert.strictEqual(whole, `sha256:${expectedWhole}`);
    });
  });
});
