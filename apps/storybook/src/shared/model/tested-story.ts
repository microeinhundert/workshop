import { Option, pipe, String } from 'effect';
import type { StoryContext } from 'storybook/internal/types';
import type { Report } from 'storybook/preview-api';

/**
 * What the shell's checks read of the story a test ran.
 */
export type TestedStory = Pick<StoryContext, 'globals' | 'id' | 'parameters' | 'tags'>;

/**
 * What Storybook notes on the test of a story: which one it was, and what its addons say of it.
 */
export interface StoryNote {
  readonly reports?: readonly Report[];
  readonly storyId?: StoryContext['id'];
}

/**
 * What parts the id of a story from the name of a `.test()` of it.
 */
const TEST_SEPARATOR = ':';

/**
 * The id of the story a test ran, none for a `.test()` of one,
 * which starts from the same view, and for a test that is no story.
 */
export const ownStoryId = ({ storyId }: StoryNote): Option.Option<string> => {
  return pipe(
    Option.fromNullishOr(storyId),
    Option.filter((id) => {
      return !pipe(id, String.includes(TEST_SEPARATOR));
    }),
  );
};
