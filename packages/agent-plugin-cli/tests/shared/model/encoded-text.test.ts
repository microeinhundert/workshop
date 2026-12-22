import { assert, describe, it } from '@effect/vitest';
import { assertTrue } from '@effect/vitest/utils';
import { Option, Result } from 'effect';
import { Yaml } from 'effect/encoding';

import { requireJson, requireYaml, utf8Text } from '#src/shared/model/encoded-text.ts';

describe('encoded text', () => {
  it('decodes valid UTF-8, a byte order mark included', () => {
    assert.deepStrictEqual(utf8Text(new TextEncoder().encode('héllo')), Option.some('héllo'));
    assert.deepStrictEqual(utf8Text(new Uint8Array([0xef, 0xbb, 0xbf, 0x61])), Option.some('\uFEFFa'));
    assert.deepStrictEqual(utf8Text(new Uint8Array([])), Option.some(''));
  });

  it('reads bytes that are no UTF-8 as none', () => {
    assert.deepStrictEqual(utf8Text(new Uint8Array([0xff, 0xfe])), Option.none());
    assert.deepStrictEqual(utf8Text(new Uint8Array([0x61, 0xc3])), Option.none());
  });

  it('parses a JSON document and gives the parser message for invalid syntax', () => {
    const failed = Result.getFailure(requireJson('{ nope'));

    assert.deepStrictEqual(
      requireJson('{"first":[1,null]}'),
      Result.succeed({
        first: [1, null],
      }),
    );
    assert.isTrue(Option.isSome(failed));
    assert.isTrue(
      Option.exists(failed, (message) => {
        return message.length > 0;
      }),
    );
  });

  it('reads a YAML document as JSON', () => {
    assert.deepStrictEqual(
      requireYaml('first: 1\nsecond:\n  - x\n'),
      Result.succeed({
        first: 1,
        second: ['x'],
      }),
    );
  });

  it.each([
    {
      reason: 'invalid syntax',
      text: 'first: [1\n',
    },
    {
      reason: 'a tag that is no part of its core',
      text: 'first: !!timestamp 2020-01-01\n',
    },
  ])('refuses YAML with $reason, in the words of the parser', ({ text }) => {
    const refused = Result.mapError(Yaml.parse(text), ({ message }) => {
      return message;
    });

    assertTrue(Result.isFailure(refused));
    assert.isNotEmpty(refused.failure);
    assert.deepStrictEqual(requireYaml(text), Result.fail(refused.failure));
  });
});
