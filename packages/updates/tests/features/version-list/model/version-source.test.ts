import { assert, describe, it } from '@effect/vitest';
import { refusalAt } from '@microeinhundert/test-kit';
import { Effect, Schema } from 'effect';

import { VersionSource } from '#src/features/version-list/model/version-source.ts';

/**
 * Reads a source whose list is at an address.
 */
const sourceAt = (list: string) => {
  return Schema.decodeEffect(VersionSource)({
    list,
    publicKey: '',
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
});
