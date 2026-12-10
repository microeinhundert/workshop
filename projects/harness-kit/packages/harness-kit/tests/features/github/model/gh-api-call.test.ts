import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { readGhApiCall } from '#src/features/github/model/gh-api-call.ts';

describe('readGhApiCall', () => {
  it.each([
    {
      name: 'reads the method of a cluster of flags ending in -X, whose value is the next word',
      want: {
        endpoint: Option.some('repos/o/r/pulls/1/merge'),
        fields: [],
        input: false,
        method: Option.some('PUT'),
      },
      words: ['-iX', 'PUT', 'repos/o/r/pulls/1/merge'],
    },
    {
      name: 'reads the method attached to a cluster',
      want: {
        endpoint: Option.some('repos/o/r/pulls/1/merge'),
        fields: [],
        input: false,
        method: Option.some('PUT'),
      },
      words: ['-iXPUT', 'repos/o/r/pulls/1/merge'],
    },
    {
      name: 'reads a field attached to its option and a method after =',
      want: {
        endpoint: Option.some('repos/o/r/issues/1'),
        fields: ['body=x'],
        input: false,
        method: Option.some('PATCH'),
      },
      words: ['--method=PATCH', '-fbody=x', 'repos/o/r/issues/1'],
    },
    {
      name: 'reads every word after -- as an operand and the input option',
      want: {
        endpoint: Option.some('-X'),
        fields: [],
        input: true,
        method: Option.none(),
      },
      words: ['--input', '-', '--', '-X'],
    },
  ])('$name', ({ want, words }) => {
    assert.deepStrictEqual(readGhApiCall(words), want);
  });
});
