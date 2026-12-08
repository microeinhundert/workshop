import { assert, describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Effect, Schema } from 'effect';

import { AttachmentError, AttachmentTooLarge } from '#src/shared/model/attachment-failures.ts';
import { NotFoundError, OperationError, StudioFailureSchema } from '#src/shared/model/studio-failures.ts';

/**
 * A Studio failure as the JSON text a client receives.
 */
const WireFailure = StudioFailureSchema.pipe(Schema.toCodecJson, Schema.fromJsonString);

describe('Studio failures', () => {
  it('gives custom failures their class name in diagnostics', () => {
    const failure = NotFoundError.make({
      message: 'missing',
    });

    assert.strictEqual(failure.name, 'NotFoundError');
  });

  it('recognizes tagged application-owned failures', () => {
    const failure = AttachmentError.make({
      message: 'test',
      reason: AttachmentTooLarge.make(),
    });

    assert.isTrue(Schema.is(StudioFailureSchema)(failure));
  });

  it.effect('keeps the cause of a failure on the server when the failure crosses to a client', () => {
    return Effect.gen(function* () {
      const failure = OperationError.make({
        cause: new TypeError('https://private.example/path?secret=key'),
        message: 'Studio could not complete this operation',
      });

      const text = yield* Schema.encodeEffect(WireFailure)(failure);
      const received = yield* Schema.decodeEffect(WireFailure)(text);

      assert.notMatch(text, /cause|private\.example|secret/u);
      deepStrictEqual(
        received,
        OperationError.make({
          message: 'Studio could not complete this operation',
        }),
      );
    });
  });
});
