import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { remoteBasename } from '#src/features/project/api/project-identity.ts';

describe('remoteBasename', () => {
  it.each([
    {
      expected: Option.some('api'),
      url: 'https://host.example/team/api.git',
    },
    {
      expected: Option.some('api'),
      url: 'git@host.example:team/api.git',
    },
    {
      expected: Option.some('api'),
      url: 'ssh://git@host.example/team/api/',
    },
    {
      expected: Option.some('api'),
      url: 'https://host.example/api.git',
    },
    {
      expected: Option.none(),
      url: '',
    },
  ])('reads the name of $url', ({ expected, url }) => {
    assert.deepStrictEqual(remoteBasename(url), expected);
  });
});
