import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { storyPicture } from '#src/shared/model/story-picture.ts';

describe('storyPicture', () => {
  it('names the picture of a story after its id', () => {
    assert.deepStrictEqual(
      storyPicture({
        storyId: 'ui-button--main',
      }),
      Option.some('ui-button--main'),
    );
  });

  it('keeps none for a test of a story, nor for a test that is no story', () => {
    const ofTest = storyPicture({
      storyId: 'ui-button--main:tells-of-a-press',
    });

    assert.deepStrictEqual([ofTest, storyPicture({})], [Option.none(), Option.none()]);
  });
});
