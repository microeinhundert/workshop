import { assert, describe, it } from '@effect/vitest';
import { Effect, Stream } from 'effect';

import { hashOf } from '#src/shared/api/content-hash.ts';

describe('Hash of a content', () => {
  it.effect('is the SHA-256 of all its pieces', () => {
    return Effect.gen(function* () {
      const encoder = new TextEncoder();
      const hash = yield* hashOf(Stream.make(encoder.encode('a'), encoder.encode('bc')));

      // The digest FIPS 180-4 gives for `abc`.
      assert.strictEqual(hash, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    });
  });
});
