import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { unusedCrypto } from '#src/shared/lib/unused-crypto.ts';

describe('Unused crypto', () => {
  it.effect('builds working Web Crypto services', () => {
    return Effect.gen(function* () {
      const { aead, random } = yield* unusedCrypto;

      const bytes = yield* random.randomBytes(4);

      assert.lengthOf(bytes, 4);
      assert.isDefined(aead);
    });
  });
});
