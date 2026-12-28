import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { storyPicture } from '#src/shared/model/story-picture.ts';

describe('storyPicture', () => {
  it.each([
    {
      expected: Option.some('ui-button--main'),
      id: 'ui-button--main',
      tags: ['autodocs', 'picture'],
      title: 'names the picture of a story that keeps one after its id',
    },
    {
      expected: Option.none(),
      id: 'ui-button--main',
      tags: ['autodocs'],
      title: 'keeps none for a story without the tag',
    },
    {
      expected: Option.none(),
      id: 'ui-button--main:tells-of-a-press',
      tags: ['picture'],
      title: 'keeps none for a test of a story that has one',
    },
  ])('$title', ({ expected, id, tags }) => {
    const picture = storyPicture(
      {
        storyId: id,
      },
      tags,
    );

    assert.deepStrictEqual(picture, expected);
  });

  it('keeps none for a test that is no story', () => {
    assert.deepStrictEqual(storyPicture({}, ['picture']), Option.none());
  });
});
