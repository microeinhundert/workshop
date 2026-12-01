import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Filter, pipe, Schema } from 'effect';
import { RpcSchema } from 'effect/rpc';

import { RPC_DEFECT } from '#src/shared/model/rpc/rpc-failure-options.ts';
import { StudioRpcs } from '#src/shared/model/rpc/studio-rpcs.ts';
import { StudioFailureSchema } from '#src/shared/model/studio-failures.ts';

describe('Studio RPCs', () => {
  it.effect('encode a defect without the error it wraps', () => {
    return Effect.gen(function* () {
      const defect = new TypeError('Studio RPC failed', {
        cause: new Error('https://private.example/path?secret=key'),
      });

      const text = yield* RPC_DEFECT.pipe(Schema.toCodecJson, Schema.fromJsonString, Schema.encodeEffect)(defect);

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

  it('fail every unary call with a Studio failure', () => {
    const unary = Array.filter([...StudioRpcs.requests.values()], (rpc) => {
      return !RpcSchema.isStreamSchema(rpc.successSchema);
    });

    assert.isTrue(
      Array.every(unary, (rpc) => {
        return rpc.errorSchema === StudioFailureSchema;
      }),
    );
  });

  it('fail every stream with a Studio failure', () => {
    const streams = Array.filterMap([...StudioRpcs.requests.values()], (rpc) => {
      return pipe(rpc.successSchema, Filter.fromPredicate(RpcSchema.isStreamSchema));
    });

    assert.isNotEmpty(streams);
    assert.isTrue(
      Array.every(streams, (stream) => {
        return stream.error === StudioFailureSchema;
      }),
    );
  });
});
