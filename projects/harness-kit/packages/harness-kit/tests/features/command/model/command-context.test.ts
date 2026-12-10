import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { optionValue } from '#src/features/command/model/command-context.ts';

describe('optionValue', () => {
  it.each([
    {
      args: ['get', 'pods', '--context', 'prod'],
      name: 'reads the next word',
      want: Option.some('prod'),
    },
    {
      args: ['--context=prod', 'get'],
      name: 'reads the word after =',
      want: Option.some('prod'),
    },
    {
      args: ['--context', 'a', '--context=b'],
      name: 'reads the first one given',
      want: Option.some('a'),
    },
    {
      args: ['exec', 'pod', '--', 'tool', '--context', 'staging'],
      name: 'ignores an option after --, which belongs to the program run',
      want: Option.none(),
    },
    {
      args: ['get'],
      name: 'reads none when it is not given',
      want: Option.none(),
    },
  ])('$name', ({ args, want }) => {
    assert.deepStrictEqual(optionValue(args, '--context'), want);
  });
});
