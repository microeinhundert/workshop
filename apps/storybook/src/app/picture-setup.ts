import { Option, pipe } from 'effect';
import { afterEach, expect } from 'vitest';
import { page } from 'vitest/browser';

import { shownStory } from '#src/shared/lib/shown-story.ts';
import { hasPassed } from '#src/shared/lib/story-outcome.ts';
import { storyPicture } from '#src/shared/model/story-picture.ts';

/**
 * Compares the whole window of each story that has a picture with it, once the story has passed.
 */
afterEach(async ({ task }) => {
  const picture = pipe(
    shownStory(),
    Option.flatMap(({ tags }) => {
      return storyPicture(task.meta, tags);
    }),
    Option.filter(() => {
      return hasPassed(task);
    }),
  );

  if (Option.isSome(picture)) {
    // Soft, so that the same run goes on to the accessibility of the story and tells both.
    await expect.soft(page.elementLocator(document.body)).toMatchScreenshot(picture.value);
  }
});
