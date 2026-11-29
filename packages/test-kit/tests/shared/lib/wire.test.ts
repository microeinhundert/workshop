import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { decodeJson, encodeJson } from '#src/shared/lib/wire.ts';

describe('Wire JSON', () => {
  it.effect('encodes a value to JSON text and decodes it back', () => {
    return Effect.gen(function* () {
      const text = yield* encodeJson({
        list: [1, true, null],
      });

      const decoded = yield* decodeJson(text);

      assert.strictEqual(text, '{"list":[1,true,null]}');
      assert.deepStrictEqual(decoded, {
        list: [1, true, null],
      });
    });
  });
});
