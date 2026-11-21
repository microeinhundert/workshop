import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Schema } from 'effect';

import { RPC_DEFECT, StudioRpcs } from '#src/shared/rpc/studio-rpcs.ts';

describe('Studio RPCs', () => {
  it.effect('encode a defect without the error it wraps', () => {
    return Effect.gen(function* () {
      const defect = new TypeError('Studio RPC failed', {
        cause: new Error('https://private.example/path?secret=key'),
      });

      const text = yield* Schema.encodeEffect(Schema.fromJsonString(Schema.toCodecJson(RPC_DEFECT)))(defect);

      assert.notMatch(text, /private\.example|secret/u);
    });
  });

  it('send the defects of every call through that encoding', () => {
    const defectSchemas = Array.map([...StudioRpcs.requests.values()], (rpc) => {
      return rpc.defectSchema;
    });

    assert.isTrue(
      Array.every(defectSchemas, (schema) => {
        return schema === RPC_DEFECT;
      }),
    );
  });
});
