import { assert, describe, it } from '@effect/vitest';

import { countedNoun } from '#src/shared/lib/counted-noun.ts';

describe('Counted noun', () => {
  it.each([
    {
      count: 0,
      text: '0 images',
    },
    {
      count: 1,
      text: '1 image',
    },
    {
      count: 4,
      text: '4 images',
    },
  ])('states $count images as $text', ({ count, text }) => {
    assert.strictEqual(countedNoun(count, 'image'), text);
  });
});
