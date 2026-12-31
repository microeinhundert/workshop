import { MutableRef, Option } from 'effect';

import type { TestedStory } from '#src/shared/model/tested-story.ts';

/**
 * The story the shell's preview was given last, none since a new test began.
 */
const lastShown = MutableRef.make(Option.none<TestedStory>());

/**
 * Notes the story that is about to be drawn, for what looks into it once its test is through:
 * Storybook takes the story off the test before Vitest's own hooks run.
 */
export const noteShownStory = (story: TestedStory): void => {
  MutableRef.set(lastShown, Option.some(story));
};

/**
 * Forgets the story of the test before.
 */
export const forgetShownStory = (): void => {
  MutableRef.set(lastShown, Option.none());
};

/**
 * The story a test has shown, none where Storybook skipped it or the test is no story.
 */
export const shownStory = (): Option.Option<TestedStory> => {
  return MutableRef.get(lastShown);
};
