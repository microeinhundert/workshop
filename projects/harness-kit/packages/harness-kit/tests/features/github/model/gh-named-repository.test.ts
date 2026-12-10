import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { ghNamedRepository } from '#src/features/github/model/gh-named-repository.ts';

describe('ghNamedRepository', () => {
  it.each([
    {
      expected: Option.some('o/r'),
      words: ['gh', 'pr', 'merge', '--repo', 'o/r'],
    },
    {
      expected: Option.some('o/r'),
      words: ['gh', 'pr', 'merge', '--repo=o/r', '3'],
    },
    {
      expected: Option.some('o/r'),
      words: ['gh', '-R', 'o/r', 'pr', 'merge'],
    },
    {
      expected: Option.some('o/r'),
      words: ['gh', 'pr', 'merge', '-Ro/r'],
    },
    {
      expected: Option.some('o/two'),
      words: ['gh', 'pr', 'merge', '-R', 'o/one', '--repo', 'o/two'],
    },
    {
      expected: Option.some('o/r'),
      words: ['gh', 'pr', 'merge', '--repo', 'github.com/o/r'],
    },
    {
      expected: Option.none(),
      words: ['gh', 'pr', 'merge', '--repo', '$REPO'],
    },
    {
      expected: Option.none(),
      words: ['gh', 'pr', 'merge', '3'],
    },
  ])('reads $words', ({ expected, words }) => {
    assert.deepStrictEqual(ghNamedRepository(words, {}), expected);
  });

  it('falls back to GH_REPO, which an option overrides', () => {
    const environment = {
      GH_REPO: 'env/repo',
    };

    assert.deepStrictEqual(ghNamedRepository(['gh', 'pr', 'merge'], environment), Option.some('env/repo'));
    assert.deepStrictEqual(ghNamedRepository(['gh', 'pr', 'merge', '-R', 'o/r'], environment), Option.some('o/r'));
  });
});
