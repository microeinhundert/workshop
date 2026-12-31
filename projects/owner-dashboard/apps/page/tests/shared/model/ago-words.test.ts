import { assert, describe, it } from '@effect/vitest';
import { DateTime } from 'effect';

import { EXAMPLE_NOW } from '#.storybook/example-moments.ts';
import { agoWords } from '#src/shared/model/ago-words.ts';

describe('How long ago something was', () => {
  it.each([
    { minutes: 1, words: 'just now' },
    { minutes: 2, words: '2 minutes ago' },
    { minutes: 89, words: '89 minutes ago' },
    { minutes: 90, words: '2 hours ago' },
    {
      minutes: 47 * 60,
      words: '47 hours ago',
    },
    {
      minutes: 48 * 60,
      words: '2 days ago',
    },
    // A clock of another machine may be ahead.
    {
      minutes: -5,
      words: 'just now',
    },
  ])('is $words after $minutes minutes', ({ minutes, words }) => {
    const time = DateTime.subtract(EXAMPLE_NOW, {
      minutes,
    });

    assert.strictEqual(agoWords(time, EXAMPLE_NOW), words);
  });
});
