import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Url } from 'effect/http';

import { mayLeadTo } from '#src/features/version-list/model/version-source.ts';

/**
 * The address of a list on another machine.
 */
const ELSEWHERE = 'https://versions.invalid/list.json';

/**
 * The address of a list on this machine.
 */
const AT_HOME = 'http://localhost:8080/list.json';

/**
 * Whether a source whose list is at an address may lead on to another one.
 */
const leads = Effect.fnUntraced(function* (list: string, address: string) {
  const from = yield* Effect.fromResult(Url.fromString(list));
  const to = yield* Effect.fromResult(Url.fromString(address));

  return mayLeadTo(from, to);
});

describe('mayLeadTo', () => {
  it.effect.each([
    {
      address: 'https://archives.invalid/one.tar.gz',
      list: ELSEWHERE,
    },
    {
      address: 'https://localhost.archives.invalid/one.tar.gz',
      list: ELSEWHERE,
    },
    {
      address: 'https://[2001:db8::1]/one.tar.gz',
      list: ELSEWHERE,
    },
    {
      address: 'https://archives.invalid/one.tar.gz',
      list: AT_HOME,
    },
    {
      address: 'http://127.0.0.1:9090/one.tar.gz',
      list: AT_HOME,
    },
  ])('lets the list at $list lead to $address', ({ address, list }) => {
    return Effect.gen(function* () {
      const isAllowed = yield* leads(list, address);

      assert.isTrue(isAllowed);
    });
  });

  it.effect.each([
    {
      address: 'https://localhost/one.tar.gz',
    },
    {
      address: 'https://app.localhost./one.tar.gz',
    },
    {
      address: 'https://127.0.0.2/one.tar.gz',
    },
    {
      address: 'https://0.0.0.0/one.tar.gz',
    },
    {
      address: 'https://[::1]/one.tar.gz',
    },
    {
      address: 'https://[::ffff:127.0.0.1]/one.tar.gz',
    },
  ])('lets no list of another machine lead to $address on this one', ({ address }) => {
    return Effect.gen(function* () {
      const isAllowed = yield* leads(ELSEWHERE, address);

      assert.isFalse(isAllowed);
    });
  });

  it.effect.each([
    {
      list: ELSEWHERE,
    },
    {
      list: AT_HOME,
    },
  ])('lets the list at $list lead to no address anyone can listen in on', ({ list }) => {
    return Effect.gen(function* () {
      const isAllowed = yield* leads(list, 'http://archives.invalid/one.tar.gz');

      assert.isFalse(isAllowed);
    });
  });
});
