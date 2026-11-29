import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { returnPath } from '#src/features/sign-in/lib/return-path.ts';

describe('Return path', () => {
  it.each([
    {
      expected: '/library?filter=favorites#top',
      requested: '/library?filter=favorites#top',
    },
    {
      expected: '/',
      requested: '/',
    },
  ])('returns to $requested', ({ expected, requested }) => {
    assert.strictEqual(returnPath(Option.some(requested)), expected);
  });

  it.each([
    {
      requested: 'https://example.com/',
    },
    {
      requested: '//example.com/',
    },
    {
      requested: 'library',
    },
    {
      requested: '/signin-with-chatgpt',
    },
    {
      requested: '/signout-with-chatgpt?return_to=/',
    },
    {
      requested: '/callback',
    },
  ])('returns home instead of $requested', ({ requested }) => {
    assert.strictEqual(returnPath(Option.some(requested)), '/');
  });

  it('returns home when no return path is requested', () => {
    assert.strictEqual(returnPath(Option.none()), '/');
  });
});
