import { assert, describe, it } from '@effect/vitest';
import { refusalAt } from '@microeinhundert/test-kit';
import { Effect, Schema } from 'effect';
import { Base64 } from 'effect/encoding';

import { VersionSource } from '#src/features/version-list/model/version-source.ts';

/**
 * The text of a public key.
 */
const KEY = Base64.encode(new Uint8Array(32));

/**
 * Reads a source.
 */
const decodeSource = Schema.decodeEffect(VersionSource);

/**
 * Reads a source whose list is at an address.
 */
const sourceAt = (list: string) => {
  return decodeSource({
    list,
    publicKeys: [KEY],
  });
};

describe('VersionSource', () => {
  it.effect.each([
    {
      address: 'https://versions.invalid/list.json',
    },
    {
      address: 'http://localhost:8080/list.json',
    },
    {
      address: 'http://127.0.0.1:8080/list.json',
    },
    {
      address: 'http://[::1]:8080/list.json',
    },
  ])('takes the address $address', ({ address }) => {
    return Effect.gen(function* () {
      const { list } = yield* sourceAt(address);

      assert.strictEqual(list.href, address);
    });
  });

  it.effect.each([
    {
      address: 'http://versions.invalid/list.json',
    },
    {
      address: 'http://localhost.versions.invalid/list.json',
    },
    {
      address: 'file:///list.json',
    },
    {
      address: 'ftp://localhost/list.json',
    },
  ])('refuses the address $address', ({ address }) => {
    return Effect.gen(function* () {
      const { message } = yield* Effect.flip(sourceAt(address));

      assert.strictEqual(message, refusalAt(['list'], 'an https address, or an http address of this machine'));
    });
  });

  it.effect('refuses a key of another length, since no signature would ever hold', () => {
    return Effect.gen(function* () {
      const source = decodeSource({
        list: 'https://versions.invalid/list.json',
        publicKeys: [KEY, 'AQID'],
      });

      const { message } = yield* Effect.flip(source);

      assert.strictEqual(message, refusalAt(['publicKeys', 1], 'an Ed25519 public key, as create-key prints it'));
    });
  });

  it.effect('refuses a key that stands there twice, however it is written, since it leaves no spare one', () => {
    return Effect.gen(function* () {
      const source = decodeSource({
        list: 'https://versions.invalid/list.json',
        publicKeys: [KEY, `\n${KEY}`],
      });

      const { message } = yield* Effect.flip(source);

      assert.strictEqual(message, refusalAt(['publicKeys'], 'Expected public keys that differ'));
    });
  });
});
