import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, pipe, Redacted, Schema, String } from 'effect';

import { ConnectionFormSchema, ConnectionKeySchema, MAX_KEY_LENGTH, MIN_KEY_LENGTH } from '#src/features/connections/model/connection-request.ts';

/**
 * A key of the given length.
 */
const keyOfLength = (length: number) => {
  return pipe('k', String.repeat(length));
};

/**
 * Decodes a key's text as the key field and the Worker judge it.
 */
const decodeKey = Schema.decodeUnknownOption(ConnectionKeySchema);

describe('Connection request', () => {
  describe('key schema', () => {
    it('accepts a key of the shortest and the longest length', () => {
      assert.deepStrictEqual([decodeKey(keyOfLength(MIN_KEY_LENGTH)), decodeKey(keyOfLength(MAX_KEY_LENGTH))], [Option.some(keyOfLength(MIN_KEY_LENGTH)), Option.some(keyOfLength(MAX_KEY_LENGTH))]);
    });

    it('rejects a key shorter or longer than the key field allows', () => {
      assert.deepStrictEqual([decodeKey(keyOfLength(MIN_KEY_LENGTH - 1)), decodeKey(keyOfLength(MAX_KEY_LENGTH + 1))], [Option.none(), Option.none()]);
    });

    it('trims a pasted key and judges its length without the whitespace', () => {
      assert.deepStrictEqual([decodeKey(`  ${keyOfLength(MIN_KEY_LENGTH)}\n`), decodeKey(`   ${keyOfLength(MIN_KEY_LENGTH - 1)}   `)], [Option.some(keyOfLength(MIN_KEY_LENGTH)), Option.none()]);
    });
  });

  describe('form schema', () => {
    it.effect('redacts the posted key as it decodes it, whatever its length', () => {
      return Effect.gen(function* () {
        const form = new FormData();
        form.append('key', 'short');

        const decoded = yield* Schema.decodeEffect(ConnectionFormSchema)(form);

        assert.strictEqual(Redacted.value(decoded.key), 'short');
      });
    });
  });
});
