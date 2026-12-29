import { Array, Option, pipe } from 'effect';

import { ownStoryId, type StoryNote } from '#src/shared/model/tested-story.ts';

/**
 * The tag of a story whose picture is kept.
 */
const PICTURE_TAG = 'picture';

/**
 * The name of the picture kept for the story a test ran, given what Storybook
 * notes on the test and the tags of the story: only one with the tag `picture` has
 * any. A `.test()` of a story has none, since it starts from the same picture.
 */
export const storyPicture = (note: StoryNote, tags: readonly string[]): Option.Option<string> => {
  return pipe(
    ownStoryId(note),
    Option.filter(() => {
      return Array.contains(tags, PICTURE_TAG);
    }),
  );
};
